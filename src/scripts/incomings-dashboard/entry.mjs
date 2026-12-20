import { runIncomingsDashboard } from './incomings-dashboard.mjs';

try {
  runIncomingsDashboard(window);
} catch (error) {
  alert(`Incomings Dashboard: ${error.message}`);
}
