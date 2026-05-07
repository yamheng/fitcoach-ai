export function exerciseName(id: string): string {
  const map: Record<string, string> = {
    squat: '深蹲',
    pushup: '俯卧撑',
    lunge: '弓步蹲',
    plank: '平板支撑',
    jumping_jack: '开合跳',
  }
  return map[id] ?? id
}

export const ACHIEVEMENT_META: Record<string, { title: string; icon: string; desc: string }> = {
  first_workout: { title: '第一步', icon: '🌱', desc: '完成第一次训练' },
  reps_50:       { title: '小试牛刀', icon: '🔥', desc: '累计完成 50 次' },
  reps_200:      { title: '渐入佳境', icon: '⚡', desc: '累计完成 200 次' },
  reps_1000:     { title: '千锤百炼', icon: '🏆', desc: '累计完成 1000 次' },
  streak_3:      { title: '三日打卡', icon: '📅', desc: '连续训练 3 天' },
  streak_7:      { title: '周习惯', icon: '🎯', desc: '连续训练 7 天' },
  perfect_rep:   { title: '标准王', icon: '⭐', desc: '一次训练均分 95+' },
  five_exercises:{ title: '全能选手', icon: '🌈', desc: '尝试全部 5 个动作' },
}
