#!/usr/bin/env python3
"""Generate matplotlib charts from measure/data/*.json.

Outputs are saved to docs/visuals/.
"""
import json
import os
from pathlib import Path

import matplotlib.pyplot as plt

DATA = Path("measure/data")
OUT = Path("docs/visuals")
OUT.mkdir(parents=True, exist_ok=True)


def load(name):
    p = DATA / name
    return json.loads(p.read_text()) if p.exists() else None


def bar_p50_p95(metrics, title, filename, ylabel="ms"):
    labels = [m["label"] for m in metrics]
    p50s = [m["p50"] for m in metrics]
    p95s = [m["p95"] for m in metrics]
    x = range(len(labels))
    fig, ax = plt.subplots(figsize=(7, 4))
    width = 0.35
    ax.bar([i - width/2 for i in x], p50s, width, label="p50")
    ax.bar([i + width/2 for i in x], p95s, width, label="p95")
    ax.set_xticks(list(x))
    ax.set_xticklabels(labels, rotation=15)
    ax.set_ylabel(ylabel)
    ax.set_title(title)
    ax.legend()
    fig.tight_layout()
    fig.savefig(OUT / filename, dpi=150)
    plt.close(fig)
    print(f"wrote {OUT / filename}")


def main():
    fork = load("fork-latency.json")
    webhook = load("webhook-latency.json")
    io = load("io-latency.json")

    metrics = []
    if fork:
        metrics.append({"label": "fork create", "p50": fork["p50"], "p95": fork["p95"]})
    if webhook:
        metrics.append({"label": "write→webhook", "p50": webhook["p50"], "p95": webhook["p95"]})
    if metrics:
        bar_p50_p95(metrics, "Tigris control-plane latency (n≥20 each)", "control-plane-latency.png")

    if io:
        put_metrics = []
        get_metrics = []
        for size_key in sorted(io.keys(), key=lambda k: int(k.replace("kb", ""))):
            put_metrics.append({"label": size_key, "p50": io[size_key]["put"]["p50"], "p95": io[size_key]["put"]["p95"]})
            get_metrics.append({"label": size_key, "p50": io[size_key]["get"]["p50"], "p95": io[size_key]["get"]["p95"]})
        bar_p50_p95(put_metrics, "Tigris PUT latency by object size (n≥20)", "put-latency.png")
        bar_p50_p95(get_metrics, "Tigris GET latency by object size (n≥20)", "get-latency.png")


if __name__ == "__main__":
    main()
