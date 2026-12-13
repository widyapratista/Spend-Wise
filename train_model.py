"""Train an offline exploration model and audit the two retail datasets."""
import argparse
import csv
import json
import math
import random
import statistics
from pathlib import Path

FEATURES = {
    "food": "food", "transport": "transportation", "education": "books_supplies",
    "housing": "housing", "personal": "personal_care", "entertainment": "entertainment",
    "technology": "technology", "health": "health_wellness", "other": "miscellaneous",
}


def read(path):
    with path.open(encoding="utf-8-sig", newline="") as file:
        return list(csv.DictReader(file))


def distance(a, b):
    return sum((x - y) ** 2 for x, y in zip(a, b))


def averaged(points):
    return [statistics.mean(column) for column in zip(*points)]


def classify(point, centers):
    return min(range(len(centers)), key=lambda i: distance(point, centers[i]))


def fit(points, k, seed):
    rng = random.Random(seed)
    centers = [rng.choice(points)]
    while len(centers) < k:
        weights = [min(distance(point, center) for center in centers) for point in points]
        centers.append(rng.choices(points, weights=weights, k=1)[0])
    for _ in range(100):
        groups = [[] for _ in centers]
        for point in points:
            groups[classify(point, centers)].append(point)
        updated = [averaged(group) if group else rng.choice(points) for group in groups]
        if max(distance(a, b) for a, b in zip(centers, updated)) <= 1e-12:
            break
        centers = updated
    return centers


def portfolio(rows):
    compositions = []
    for row in rows:
        values = [float(row[column]) for column in FEATURES.values()]
        total = sum(values)
        if total > 0:
            compositions.append([value / total for value in values])
    return compositions


def evaluate(points, centers):
    assigned = [classify(point, centers) for point in points]
    groups = [[j for j, group in enumerate(assigned) if group == i] for i in range(len(centers))]
    silhouettes = []
    for i, point in enumerate(points):
        same = [j for j in groups[assigned[i]] if j != i]
        alternate = [group for j, group in enumerate(groups) if j != assigned[i] and group]
        if not same or not alternate:
            silhouettes.append(0)
            continue
        own = statistics.mean(math.sqrt(distance(point, points[j])) for j in same)
        nearest = min(statistics.mean(math.sqrt(distance(point, points[j])) for j in group) for group in alternate)
        silhouettes.append((nearest - own) / max(own, nearest) if max(own, nearest) else 0)
    return {
        "holdout": len(points),
        "holdoutClusterSizes": [len(group) for group in groups],
        "holdoutSilhouette": round(statistics.mean(silhouettes), 4),
        "holdoutMeanSquaredDistance": round(statistics.mean(distance(p, centers[i]) for p, i in zip(points, assigned)), 6),
    }


def audit_retail(path):
    rows = read(path)
    ids = {row["Customer ID"] for row in rows if row["Customer ID"]}
    return {"name": path.name, "rows": len(rows), "uniqueIds": len(ids),
            "missingAmounts": sum(not row["Purchase Amount (USD)"].strip() for row in rows)}, ids


def main():
    parser = argparse.ArgumentParser()
    parser.add_argument("--student", type=Path, required=True)
    parser.add_argument("--behavior", type=Path, required=True)
    parser.add_argument("--trends", type=Path, required=True)
    parser.add_argument("--output", type=Path, default=Path(__file__).resolve().parents[1] / "model.js")
    args = parser.parse_args()
    points = portfolio(read(args.student))
    if len(points) < 20 or len({tuple(point) for point in points}) < 3:
        raise ValueError("Gunakan minimal 20 profil valid dengan setidaknya tiga komposisi unik.")
    random.Random(42).shuffle(points)
    split = int(len(points) * 0.8)
    train, holdout = points[:split], points[split:]
    centers = fit(train, k=3, seed=42)
    metrics = evaluate(holdout, centers)
    averaged_train = averaged(train)
    metrics["baselineMeanSquaredDistance"] = round(statistics.mean(distance(point, averaged_train) for point in holdout), 6)
    distances = sorted(min(distance(point, center) for center in centers) for point in train)
    behavior, behavior_ids = audit_retail(args.behavior)
    trends, trends_ids = audit_retail(args.trends)
    keys = list(FEATURES)
    model = {
        "method": "k-means",
        "samples": len(train),
        "features": keys,
        "distanceLimit": distances[math.ceil(len(distances) * 0.95) - 1],
        "clusters": [
            {"centroid": center, "dominant": [keys[index] for index in sorted(range(len(keys)), key=lambda index: center[index], reverse=True)[:2]]}
            for center in centers
        ],
        "evaluation": metrics,
        "retail": [behavior, trends],
        "retailSharedIds": len(behavior_ids & trends_ids),
    }
    args.output.write_text("window.SpendWiseModel = " + json.dumps(model, ensure_ascii=False, indent=2) + ";\n", encoding="utf-8")
    print(json.dumps(metrics, indent=2))


if __name__ == "__main__":
    main()
