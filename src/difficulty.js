export const difficultyNames=['Easy','Medium','Hard']

// Save names so the old Club (0) and Pro (1) settings keep their original pace.
export function savedDifficulty(value){
  if(value===0||value===1)return value+1
  return Math.max(0,difficultyNames.indexOf(value))
}

// Keep Easy unchanged; Medium exceeds the old Club pace. On Hard this is only
// the cornering ability: pack.js keeps the rivals around the player.
// Bound the skill to keep reaction time and braking models in a sensible range.
export const driverSkill=difficulty=>[-1,.7,1.8][difficulty]??-1
