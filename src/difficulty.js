export const difficultyNames=['Easy','Medium','Hard']

// Save names so the old Club (0) and Pro (1) settings keep their original pace.
export function savedDifficulty(value){
  if(value===0||value===1)return value+1
  return Math.max(0,difficultyNames.indexOf(value))
}

// The road and circuit pace models were tuned at 0 (Club) and 1 (Pro).
export const driverSkill=difficulty=>difficulty-1
