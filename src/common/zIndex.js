// Shared z-index values for floating UI layers.
// Keep every floating layer in a known band so popups stay above windows
// and below message boxes.
const Z_INDEX = {
  WINDOW_LOWER: 700,
  WINDOW_UPPER: 750,
  POPUP: 800,
  MESSAGE_BOX: 901,
};

export default Z_INDEX;
