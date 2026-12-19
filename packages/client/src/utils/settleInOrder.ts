export async function settleInOrder(
  steps: ReadonlyArray<() => unknown>
): Promise<void> {
  const errors = await steps.reduce<Promise<unknown[]>>(
    async (previous, step) => {
      const errors = await previous;
      try {
        await step();
        return errors;
      } catch (error) {
        return [...errors, error];
      }
    },
    Promise.resolve([])
  );
  if (errors.length === 1) {
    throw errors[0];
  }
  if (errors.length > 1) {
    // Hermes before React Native 0.72 has no AggregateError.
    throw typeof AggregateError === "function"
      ? new AggregateError(errors, `${errors.length} steps failed`)
      : errors[0];
  }
}
