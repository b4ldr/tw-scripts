import { runSupportDistance } from './support-distance.mjs';

try {
  runSupportDistance(window);
} catch (error) {
  alert(`Support Distance: ${error.message}`);
}
