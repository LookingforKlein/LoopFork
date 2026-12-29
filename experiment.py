"""Run in PyCharm. Compare the same orders in paired trials."""
import csv
from pathlib import Path
from model import simulate

rows = []
for seed in range(30):
    for drop in (8, 4):
        for count in (7, 8):
            run = simulate(count, seed=seed, drop=drop)
            rows.append([seed, drop, count, run['seconds'], run['wait']])

with Path(__file__).with_name('results.csv').open('w', newline='', encoding='utf-8-sig') as f:
    writer = csv.writer(f)
    writer.writerow(['种子', '卸货秒数', '车辆数', '完工秒数', '累计受阻车秒'])
    writer.writerows(rows)

for drop in (8, 4):
    pairs = [r[3] for r in rows if r[1] == drop]
    print('卸货秒数', drop, '平局次数', sum(a == b for a, b in zip(pairs[::2], pairs[1::2])))
    for n in (7, 8):
        times = [r[3] for r in rows if r[1:3] == [drop, n]]
        print(n, '辆，平均用时', round(sum(times)/len(times), 2), '最慢', max(times))
