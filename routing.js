// Directed graph. One edge costs one simulation tick (at most 1 metre).
function network(road, grid) {
  const points = road.slice()
  const edges = road.map((_, i) => [(i + 1) % road.length])
  function node(x, y) {
    edges.push([])
    return points.push([x, y]) - 1
  }
  const cells = grid.map((v, i) => v === 4
    ? node(2 + 2 * (i % 8), 1.8 + 1.6 * Math.floor(i / 8)) : -1)
  function connect(a, b) {
    if (a < 0 || b < 0) return
    const [x, y] = points[a], [u, v] = points[b]
    const mid = node((x + u) / 2, (y + v) / 2)
    edges[a].push(mid)
    edges[mid].push(b)
  }
  cells.forEach((id, i) => {
    const x = 2 + 2 * (i % 8)
    if (i < 8) connect(x, id)
    if (i >= 32) connect(id, 46 - x)
    else connect(id, cells[i + 8])
    if (i % 8 < 7) connect(id, cells[i + 1])
  })
  return {points, edges}
}

function astar({points, edges}, goal, source=0, optional=false) {
  const [gx, gy] = points[goal]
  const distance = Array(points.length).fill(Infinity)
  const parent = [], open = new Set([source])
  distance[source] = 0
  function score(i) {
    const [x, y] = points[i]
    return distance[i] + Math.abs(x - gx) + Math.abs(y - gy)
  }
  while (open.size) {
    let current
    for (const i of open)
      if (current === undefined || score(i) < score(current)) current = i
    if (current === goal) {
      const path = []
      for (let i = goal; i !== undefined; i = parent[i]) path.push(i)
      return path.reverse()
    }
    open.delete(current)
    for (const next of edges[current]) {
      if (distance[current] + 1 >= distance[next]) continue
      parent[next] = current
      distance[next] = distance[current] + 1
      open.add(next)
    }
  }
  if(optional)return null
  throw Error('取货点不可达')
}

// A* chooses a path at dispatch. Priority rotates at merges; no overtaking.
function simulateRoutes(count, drop, orders, paths, length, interval, policy) {
  const cars = Array.from({length:count}, (_,i) => ({
    pos:(length - Math.ceil(i * length / count)) % length,
    target:null, loaded:false, timer:0, path:[]
  }))
  const jobs = orders.map((target,id)=>({id:id+1, target, release:id*interval}))
  const pending = []
  let released = 0, done = 0, wait = 0
  const frames = []
  for (let time = 0; time < 100000; time++) {
    while (released < jobs.length && jobs[released].release <= time)
      pending.push(jobs[released++])
    const used = new Set(cars.map(car => car.pos))
    const view = []
    for (let j = 0; j < count; j++) {
      const i = (time + j) % count, car = cars[i]
      const {pos, loaded} = car
      if (pos === 0 && car.target === null && pending.length) {
        // Prefer a less busy pickup station. Break ties by release order.
        let pick = 0
        if (policy === 'balance') {
          const load = target => cars.filter(c => !c.loaded && c.target === target).length
          for (let n=1; n<pending.length; n++)
            if (load(pending[n].target) < load(pending[pick].target)) pick = n
        }
        car.job = pending.splice(pick, 1)[0]
        car.job.vehicle = i
        car.job.start = time
        car.target = car.job.target
        car.path = paths[car.target].slice(1)
      }
      if (!car.timer) {
        if (!loaded && pos === car.target) car.timer = 5
        if (loaded && pos === 0) car.timer = drop
      }
      const next = car.path[0] ?? ((pos + 1) % length)
      let state = Number(loaded)
      if (car.timer) state += 2
      else if (used.has(next)) state += 4
      else used.add(next)
      view[i] = [pos, state]
    }
    frames.push([done, wait, view])
    if (done === orders.length) return {count,seconds:time,wait,frames,jobs}
    cars.forEach((car, i) => {
      if (view[i][1] >= 4) wait += Number(car.target !== null)
      else if (car.timer) {
        if (--car.timer === 0) {
          if (car.loaded) { done++; car.job.end = time + 1; car.target = null }
          car.loaded = !car.loaded
        }
      } else car.pos = car.path.shift() ?? ((car.pos + 1) % length)
    })
  }
  throw Error('超出仿真时限')
}

function planRoutes(data, grid, interval=0, policy='fifo') {
  const graph = network(data.road, grid)
  const paths = Object.fromEntries(data.picks.map(p => [p, astar(graph, p)]))
  const results = {points:graph.points, paths}
  for (const d of [4,8]) results[d] = data[d].map(({count}) =>
    simulateRoutes(count, d, data.orders, paths, data.road.length, interval, policy))
  return results
}
if (typeof module !== 'undefined') module.exports = {network, astar, planRoutes}
