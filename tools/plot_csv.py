#!/usr/bin/env python3
"""Plot a gateway CSV export (wsn.csv) in the same neon style as the web page.

Download the CSV from the gateway web page (Export CSV) or with
    curl -o wsn.csv http://192.168.4.1/api/export.csv
then run
    python tools/plot_csv.py wsn.csv

Writes wsn.png next to the CSV (or the path given with -o) and prints the
average current per node and power mode as a Markdown table, ready to paste
into the README.

CSV columns (see gateway/components/webui/webui.c):
    time_s,node,mode,temp_c,humidity_pct,pressure_hpa,battery_mv,
    current_ua,voltage_mv,flags
"""

import argparse
import sys
from pathlib import Path

import matplotlib

import matplotlib.pyplot as plt
import mplcyberpunk  # noqa: F401  (registers the "cyberpunk" style)
import pandas as pd

# Same colours as web_page.js, so the PNG matches the live page.
NODE_PALETTE = ["#08F7FE", "#FE53BB", "#F5D300", "#00ff9f", "#FF9E3D", "#B388FF"]
MODE_ORDER = ["active", "light", "deep"]
MODE_LABEL = {"active": "Active", "light": "Light sleep", "deep": "Deep sleep"}
MODE_COLOR = {"active": "#08F7FE", "light": "#F5D300", "deep": "#00ff9f"}

# A sensor or measurement that is not present is sent as 0 (see protocol.h).
FLAG_SENSOR_ERR = 0x02

REQUIRED = [
    "time_s", "node", "mode", "temp_c", "humidity_pct", "pressure_hpa",
    "battery_mv", "current_ua", "voltage_mv", "flags",
]


def node_color(node: int) -> str:
    return NODE_PALETTE[(node - 1) % len(NODE_PALETTE)]


def load(path: Path) -> pd.DataFrame:
    df = pd.read_csv(path)
    missing = [c for c in REQUIRED if c not in df.columns]
    if missing:
        sys.exit(f"{path}: not a gateway CSV export, missing columns: {', '.join(missing)}")
    if df.empty:
        sys.exit(f"{path}: no samples")

    df["flags"] = df["flags"].apply(lambda v: int(str(v), 0))
    df["mode"] = df["mode"].str.strip().str.lower()
    df["time_min"] = (df["time_s"] - df["time_s"].min()) / 60.0
    df["battery_v"] = df["battery_mv"] / 1000.0
    df["current_ma"] = df["current_ua"] / 1000.0

    sensor_ok = (df["flags"] & FLAG_SENSOR_ERR) == 0
    df["temp_c"] = df["temp_c"].where(sensor_ok)
    df["humidity_pct"] = df["humidity_pct"].where(sensor_ok)
    df["pressure_hpa"] = df["pressure_hpa"].where(sensor_ok & (df["pressure_hpa"] != 0))
    df["battery_v"] = df["battery_v"].where(df["battery_mv"] != 0)
    ina = (df["current_ua"] != 0) | (df["voltage_mv"] != 0)
    df["current_ma"] = df["current_ma"].where(ina)
    return df


def line_panel(ax, df: pd.DataFrame, column: str, label: str) -> list:
    """One glowing line per node. Returns the line handles for the legend.

    The glow is drawn as extra copies of each line with the same label, so a
    legend has to be built from these handles, not from ax.legend() alone.
    """
    handles = []
    for node, d in df.groupby("node"):
        d = d.dropna(subset=[column])
        if d.empty:
            continue
        (line,) = ax.plot(d["time_min"], d[column], color=node_color(node), marker="o",
                          markersize=2, linewidth=1.5, label=f"Node {node}")
        handles.append(line)
    ax.set_ylabel(label)
    if handles:
        mplcyberpunk.add_underglow(ax=ax, alpha_underglow=0.08)
        mplcyberpunk.make_lines_glow(ax=ax)
    else:
        ax.text(0.5, 0.5, "no data", transform=ax.transAxes, ha="center", va="center")
    return handles


def current_panel(ax, df: pd.DataFrame) -> None:
    """Current per frame: line in the node colour, markers in the mode colour."""
    d_all = df.dropna(subset=["current_ma"])
    if d_all.empty:
        ax.text(0.5, 0.5, "no INA219 data", transform=ax.transAxes, ha="center", va="center")
        ax.set_ylabel("Current, mA")
        return

    handles = []
    for node, d in d_all.groupby("node"):
        (line,) = ax.plot(d["time_min"], d["current_ma"], color=node_color(node),
                          linewidth=1.2, label=f"Node {node}")
        handles.append(line)
    mplcyberpunk.make_lines_glow(ax=ax)
    for mode in MODE_ORDER:
        d = d_all[d_all["mode"] == mode]
        if not d.empty:
            handles.append(ax.scatter(d["time_min"], d["current_ma"], s=10,
                                      color=MODE_COLOR[mode], zorder=5, label=MODE_LABEL[mode]))
    ax.set_ylabel("Current, mA")
    ax.legend(handles=handles, loc="upper right", fontsize=8, ncol=2)


def current_table(df: pd.DataFrame) -> str:
    """Average current per node and mode, as Markdown."""
    d = df.dropna(subset=["current_ma"])
    if d.empty:
        return "No INA219 current samples in this CSV."

    rows = ["| Node | Mode | Samples | Mean, mA | Min, mA | Max, mA |",
            "| ---: | ---- | ------: | -------: | ------: | ------: |"]
    rank = {m: i for i, m in enumerate(MODE_ORDER)}
    groups = sorted(d.groupby(["node", "mode"]), key=lambda kv: (kv[0][0], rank.get(kv[0][1], 99)))
    for (node, mode), g in groups:
        rows.append(
            f"| {node} | {MODE_LABEL.get(mode, mode)} | {len(g)} | "
            f"{g['current_ma'].mean():.2f} | {g['current_ma'].min():.2f} | "
            f"{g['current_ma'].max():.2f} |"
        )
    return "\n".join(rows)


def main() -> None:
    ap = argparse.ArgumentParser(description=__doc__.splitlines()[0])
    ap.add_argument("csv", type=Path, nargs="?", default=Path("wsn.csv"),
                    help="gateway CSV export (default: wsn.csv)")
    ap.add_argument("-o", "--output", type=Path,
                    help="output image (default: CSV name with .png)")
    ap.add_argument("--show", action="store_true", help="also open the plot in a window")
    args = ap.parse_args()

    if not args.show:
        matplotlib.use("Agg")

    df = load(args.csv)
    out = args.output or args.csv.with_suffix(".png")

    plt.style.use("cyberpunk")
    fig, axes = plt.subplots(5, 1, sharex=True, figsize=(11, 13))
    nodes = line_panel(axes[0], df, "temp_c", "Temperature, °C")
    line_panel(axes[1], df, "humidity_pct", "Humidity, %")
    line_panel(axes[2], df, "pressure_hpa", "Pressure, hPa")
    line_panel(axes[3], df, "battery_v", "Battery, V")
    current_panel(axes[4], df)

    if nodes:
        axes[0].legend(handles=nodes, loc="upper right", fontsize=8)
    axes[-1].set_xlabel("Time, min (from the first sample)")
    span_min = df["time_min"].max()
    fig.suptitle(f"WSN gateway export — {df['node'].nunique()} node(s), "
                 f"{len(df)} samples, {span_min:.0f} min", fontsize=13)
    fig.tight_layout()
    fig.savefig(out, dpi=150)
    print(f"Saved {out}\n")
    print(current_table(df))

    if args.show:
        plt.show()


if __name__ == "__main__":
    main()
