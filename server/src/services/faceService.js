export const isValidDescriptor = (descriptor) => {
  return (
    Array.isArray(descriptor) &&
    descriptor.length === 128 &&
    descriptor.every((val) => typeof val === 'number' && Number.isFinite(val))
  );
};

export const computeEuclideanDistance = (descriptorA, descriptorB) => {
  if (!isValidDescriptor(descriptorA) || !isValidDescriptor(descriptorB)) {
    throw new Error('Both face descriptors must be valid 128-element numeric arrays');
  }

  let sum = 0;
  for (let i = 0; i < 128; i += 1) {
    const diff = descriptorA[i] - descriptorB[i];
    sum += diff * diff;
  }
  return Math.sqrt(sum);
};

export const distanceToConfidence = (distance) => {
  return Math.max(0, Math.min(1, Number((1 - distance).toFixed(4))));
};

