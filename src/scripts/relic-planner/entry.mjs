import { runRelicPlanner } from './relic-planner.mjs';

try {
  runRelicPlanner(window);
} catch (error) {
  alert(`Relic Planner: ${error.message}`);
}
