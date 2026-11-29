const minScale = 0.035;

const maxScale = 2.2;

const zoomSensitivity = 2.35;

export const clampScale = (value: number) => Math.min(maxScale, Math.max(minScale, value));

export const getZoomSensitivityMultiplier = (scale: number) => {
  const normalizedScale = Math.max(minScale, scale);
  const distanceFromMinScale = Math.log(normalizedScale / minScale);
  const farZoomBoost = Math.max(0, 1.25 - distanceFromMinScale / 1.45);
  const closeZoomDampening = normalizedScale > 0.9 ? 0.9 : 1;

  return closeZoomDampening * (1 + farZoomBoost);
};

export const amplifyZoomRatio = (ratio: number, currentScale: number) =>
  ratio ** (zoomSensitivity * getZoomSensitivityMultiplier(currentScale));
