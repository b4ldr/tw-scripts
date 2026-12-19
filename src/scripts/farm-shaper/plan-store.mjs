import { createJsonStore } from '../../shared/json-store.mjs';

// Saved shaping plans (one per target village) plus the wave waiting for its catapult target.
export function createPlanStore(storage, world, { now = () => new Date().toISOString() } = {}) {
  const store = createJsonStore(storage, 'farm-shaper');
  const planKey = (targetId) => `${world}:plan:${targetId}`;
  return {
    loadSettings: () => store.get(`${world}:settings`),
    saveSettings: (settings) => store.set(`${world}:settings`, settings),
    getPlan: (targetId) => store.get(planKey(targetId)),
    savePlan(plan) {
      if (!plan?.target?.id) throw new Error('The plan has no target village.');
      const record = { ...plan, next: plan.next ?? 0, savedAt: now() };
      if (!store.set(planKey(plan.target.id), record)) throw new Error('Could not save the plan in local storage.');
      return record;
    },
    findPlanByCoordinates(coord) {
      for (const key of store.keys()) {
        if (!key.startsWith(`${world}:plan:`)) continue;
        const plan = store.get(key);
        if (plan?.target?.coord === coord) return plan;
      }
      return null;
    },
    deletePlan: (targetId) => store.remove(planKey(targetId)),
    setPending: (targetId, index) => store.set(`${world}:pending`, { targetId, index }),
    getPending: () => store.get(`${world}:pending`),
    clearPending: () => store.remove(`${world}:pending`),
    markPrepared(targetId, index) {
      const plan = store.get(planKey(targetId));
      if (!plan) return null;
      plan.next = Math.max(plan.next ?? 0, index + 1);
      store.set(planKey(targetId), plan);
      return plan;
    },
  };
}
