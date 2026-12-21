// All gameplay tuning lives here (and in LEVELS below) so balance
// changes, new levels, and new modes never require hunting through
// physics/render code.

export const CONFIG = {
  width: 256, height: 240, groundY: 212, gravity: 0.32,
  gameDuration: 60, scorePerLevel: 10,
  playerSpeed: 1.9, playerJump: -7.6, playerMinX: 4, playerMaxInset: 18,
  ballRadius: 4, ballDrag: 0.998, ballGroundBounce: 0.62, ballGroundBounceMin: 1.6,
  groundRetrievalFrames: 24, ballMaxAge: 150,
  defenderMinX: 70, defenderMaxX: 200, defenderJump: -9.5, defenderGap: 26,
  rimLeft: 218, rimRight: 236, boardW: 10, boardH: 20,
  threePointX: 112, shotPeakAboveRim: 28, shotMovePenalty: 1.1, shotSpread: 0.02,
};

// Data-driven levels: adding a level is one entry here — no physics
// or rendering changes. Later this can move to levels/*.json.
export const LEVELS = [
  { rimY: 74, defenderSpeed: 1.45, defenderJumpBase: 102, sky: '#5C94FC', court: '#C84C0C' },
  { rimY: 69, defenderSpeed: 1.70, defenderJumpBase:  94, sky: '#4C7CF8', court: '#B84A10' },
  { rimY: 64, defenderSpeed: 1.95, defenderJumpBase:  86, sky: '#5C94FC', court: '#A84408' },
  { rimY: 59, defenderSpeed: 2.20, defenderJumpBase:  78, sky: '#3C6CD8', court: '#8F3A08' },
  { rimY: 54, defenderSpeed: 2.45, defenderJumpBase:  70, sky: '#2C54B8', court: '#7A3206' },
  { rimY: 49, defenderSpeed: 2.60, defenderJumpBase:  62, sky: '#2448A8', court: '#5F2804' },
  { rimY: 46, defenderSpeed: 2.85, defenderJumpBase:  55, sky: '#142E6E', court: '#4A1E03' },
];

export function levelConfig(level) {
  return LEVELS[Math.min(Math.max(level, 1), LEVELS.length) - 1];
}
