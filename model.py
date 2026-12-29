"""单向环线，每秒更新一次。位置编号从卸货口开始。"""
from collections import deque
from random import Random

ROAD = ([(x, 0) for x in range(18)] + [(18, y) for y in range(10)]
        + [(x, 10) for x in range(18, 0, -1)] + [(0, y) for y in range(10, 0, -1)])
PICKS = [30, 34, 38, 42]
FLEETS = [2, 4, 6, 7, 8, 10, 12]
PICK_SECONDS = 5
DROP_SECONDS = 8


def simulate(count, jobs=60, seed=42, drop=DROP_SECONDS):
    """全部订单在零时刻释放。每辆车从卸货口领取下一个任务。"""
    rng = Random(seed)
    orders = deque(rng.choice(PICKS) for _ in range(jobs))
    positions = [(-i * len(ROAD) // count) % len(ROAD) for i in range(count)]
    targets = [None] * count
    timers = [0] * count
    loaded = [False] * count
    done = waiting = 0
    frames = []
    for second in range(100000):
        cars = []
        occupied = set(positions)
        assert len(occupied) == count
        for i, pos in enumerate(positions):
            if pos == 0 and targets[i] is None and orders:
                targets[i] = orders.popleft()
            if timers[i] == 0:
                if pos == targets[i] and not loaded[i]:
                    timers[i] = PICK_SECONDS
                if pos == 0 and loaded[i]:
                    timers[i] = drop
            # 0 空车，1 载货，2 装货，3 卸货，4/5 受阻
            state = int(loaded[i])
            if timers[i]:
                state += 2
            elif (pos + 1) % len(ROAD) in occupied:
                state += 4
            cars.append([pos, state])
        frames.append([done, waiting, cars])
        if done == jobs:
            return dict(count=count, seconds=second, wait=waiting, frames=frames)
        # 按本秒开始时的占用情况同步更新，保留安全间隔。
        for i, (pos, state) in enumerate(cars):
            if state >= 4:
                waiting += int(targets[i] is not None)
            elif timers[i]:
                timers[i] -= 1
                if timers[i] == 0:
                    if loaded[i]:
                        done += 1
                        targets[i] = None
                        if orders:
                            targets[i] = orders.popleft()
                    loaded[i] = not loaded[i]
            else:
                positions[i] = (pos + 1) % len(ROAD)
    raise RuntimeError("超过仿真时间上限")


if __name__ == "__main__":
    for n in FLEETS:
        result = simulate(n)
        print(n, result["seconds"], result["wait"])
