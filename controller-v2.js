(() => {
  const FP = 65536;
  const TURN = 4096;
  const INF = 0x3fffffff;

  let width = 128;
  let height = 128;
  let objectives = [];
  let pathFields = [];
  let assignmentByUnit = new Map();
  let unitSpecs = {};

  const tileOf = value =>
    Math.max(0, Math.min(width - 1, Math.floor(value / FP)));

  function isPassable(hello, index) {
    return (hello.rules.terrainSpeed[hello.map.terrain[index]] || 0) > 0;
  }

  function adjacentTiles(index) {
    const x = index % width;
    const y = (index / width) | 0;
    return [
      x ? index - 1 : -1,
      x + 1 < width ? index + 1 : -1,
      y ? index - width : -1,
      y + 1 < height ? index + width : -1,
    ];
  }

  function buildPathField(hello, objective) {
    const tileCount = width * height;
    const distance = new Int32Array(tileCount);
    distance.fill(INF);
    const previousTile = new Int32Array(tileCount);
    previousTile.fill(-1);
    const queue = [];

    const captureRadius = Math.max(FP, objective.radius - FP / 4);
    const captureRadiusSquared = captureRadius * captureRadius;

    for (let index = 0; index < tileCount; index++) {
      if (isPassable(hello, index)) {
        const x = (index % width) * FP + FP / 2;
        const y = ((index / width) | 0) * FP + FP / 2;
        const dx = x - objective.x;
        const dy = y - objective.y;
        if (dx * dx + dy * dy <= captureRadiusSquared) {
          distance[index] = 0;
          queue.push(index);
        }
      }
    }

    for (let head = 0; head < queue.length; head++) {
      const currentTile = queue[head];
      for (const neighbor of adjacentTiles(currentTile)) {
        if (neighbor >= 0 && isPassable(hello, neighbor) && distance[neighbor] === INF) {
          distance[neighbor] = distance[currentTile] + 1;
          previousTile[neighbor] = currentTile;
          queue.push(neighbor);
        }
      }
    }

    return { distance, previousTile };
  }

  function angleTo(x, y, targetX, targetY) {
    const angle = Math.round(Math.atan2(targetY - y, targetX - x) * TURN / (2 * Math.PI));
    return (angle + TURN) % TURN;
  }

  function angleDelta(from, to) {
    const difference = (to - from + TURN) % TURN;
    return difference > TURN / 2 ? difference - TURN : difference;
  }

  function assignUnits(hello) {
    const units = hello.units;
    const objectiveCount = objectives.length;
    const loadByObjective = Array(objectiveCount).fill(0);
    const captureWeightByObjective = Array(objectiveCount).fill(0);

    // Assign APCs to distinct reachable high-value points first.
    const apcs = units
      .filter(unit => unit.kind === 'apc')
      .sort((left, right) => left.id - right.id);

    for (const unit of apcs) {
      let bestObjective = -1;
      let bestScore = -Infinity;

      for (let objectiveIndex = 0; objectiveIndex < objectiveCount; objectiveIndex++) {
        const unitTile = tileOf(unit.x) + width * tileOf(unit.y);
        const distance = pathFields[objectiveIndex].distance[unitTile];
        if (distance === INF || loadByObjective[objectiveIndex]) continue;

        const score = objectives[objectiveIndex].weight * 2 - distance * 0.025;
        if (score > bestScore) {
          bestScore = score;
          bestObjective = objectiveIndex;
        }
      }

      if (bestObjective < 0) break;
      assignmentByUnit.set(unit.id, bestObjective);
      loadByObjective[bestObjective]++;
      captureWeightByObjective[bestObjective] = 2;
    }

    for (const unit of units) {
      if (assignmentByUnit.has(unit.id)) continue;

      let bestObjective = -1;
      let bestScore = -Infinity;

      for (let objectiveIndex = 0; objectiveIndex < objectiveCount; objectiveIndex++) {
        const unitTile = tileOf(unit.y) * width + tileOf(unit.x);
        const distance = pathFields[objectiveIndex].distance[unitTile];
        if (distance === INF) continue;

        const unitCaptureWeight = unit.kind === 'apc' ? 2 : 1;
        const uncoveredObjectiveWeight = captureWeightByObjective[objectiveIndex]
          ? 0
          : objectives[objectiveIndex].weight * unitCaptureWeight;
        const supportWeight = loadByObjective[objectiveIndex]
          ? 0.18 * objectives[objectiveIndex].weight
          : 0;
        const score = uncoveredObjectiveWeight
          + supportWeight
          - distance * 0.025
          - loadByObjective[objectiveIndex] * 0.1;

        if (score > bestScore) {
          bestScore = score;
          bestObjective = objectiveIndex;
        }
      }

      if (bestObjective < 0) {
        for (let objectiveIndex = 0; objectiveIndex < objectiveCount; objectiveIndex++) {
          const unitTile = tileOf(unit.y) * width + tileOf(unit.x);
          if (pathFields[objectiveIndex].distance[unitTile] < INF) {
            bestObjective = objectiveIndex;
            break;
          }
        }
      }

      if (bestObjective >= 0) {
        assignmentByUnit.set(unit.id, bestObjective);
        loadByObjective[bestObjective]++;
        captureWeightByObjective[bestObjective] = Math.max(
          captureWeightByObjective[bestObjective],
          unit.kind === 'apc' ? 2 : 1,
        );
      }
    }
  }

  globalThis.controller = {
    draft() {
      return ['mbt', 'apc', 'apc', 'scout'];
    },

    hello(hello) {
      width = hello.map.width;
      height = hello.map.height;
      unitSpecs = hello.rules.units;
      objectives = hello.objectives;
      assignmentByUnit = new Map();
      pathFields = objectives.map(objective => buildPathField(hello, objective));
      assignUnits(hello);
    },

    tick(observation) {
      const orders = [];

      for (const unit of observation.units) {
        if (!unit.alive) continue;
        const objectiveIndex = assignmentByUnit.get(unit.id);
        if (objectiveIndex === undefined) continue;

        const objective = objectives[objectiveIndex];
        const pathField = pathFields[objectiveIndex];
        const tileX = tileOf(unit.x);
        const tileY = tileOf(unit.y);
        const currentTile = tileY * width + tileX;
        let waypointTile = -1;

        if (
          currentTile >= 0
          && currentTile < pathField.distance.length
          && pathField.distance[currentTile] < INF
        ) {
          waypointTile = pathField.previousTile[currentTile] >= 0
            ? pathField.previousTile[currentTile]
            : currentTile;
        } else {
          // Do not force a hull through impassable terrain if it enters a disconnected area.
          orders.push({ id: unit.id, throttle: 0, steer: 0 });
          continue;
        }

        let targetX = (waypointTile % width) * FP + FP / 2;
        let targetY = ((waypointTile / width) | 0) * FP + FP / 2;
        if (waypointTile === currentTile) {
          targetX = objective.x;
          targetY = objective.y;
        }

        const desiredAngle = angleTo(unit.x, unit.y, targetX, targetY);
        const turnError = angleDelta(unit.heading, desiredAngle);
        const order = {
          id: unit.id,
          steer: Math.max(-65536, Math.min(65536, turnError * 80)),
        };

        const inObjective = Math.hypot(unit.x - objective.x, unit.y - objective.y)
          < objective.radius * 0.72;
        order.throttle = inObjective
          ? 0
          : Math.abs(turnError) > 700 ? 26000 : 65536;

        let nearestContact = null;
        let nearestContactDistanceSquared = Infinity;
        for (const contact of observation.contacts) {
          const dx = contact.x - unit.x;
          const dy = contact.y - unit.y;
          const distanceSquared = dx * dx + dy * dy;
          if (distanceSquared < nearestContactDistanceSquared) {
            nearestContact = contact;
            nearestContactDistanceSquared = distanceSquared;
          }
        }

        if (nearestContact) {
          order.aimAt = [nearestContact.x, nearestContact.y];
          const maxRange = unitSpecs[unit.kind]?.gun?.maxRange || 0;
          if (
            Math.sqrt(nearestContactDistanceSquared) <= maxRange
            && unit.reload === 0
            && unit.ammo !== 0
          ) {
            order.fire = true;
          }
        }

        orders.push(order);
      }

      return { units: orders };
    },
  };
})();
