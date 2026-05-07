export interface User {
  id: number
  username: string
  display_name: string
  height_cm: number
  weight_kg: number
  created_at: string
}

export interface Exercise {
  id: string
  name: string
  emoji: string
  description: string
  difficulty: number
  calories_per_rep: number
  target_reps: number
  tips: string[]
  primary_muscles: string[]
  angle_rules: Record<string, number>
  is_hold?: boolean
}

export interface WorkoutRecord {
  id: number
  exercise: string
  started_at: string
  duration_sec: number
  reps: number
  avg_score: number
  calories: number
  details: RepDetail[]
}

export interface RepDetail {
  rep: number
  score: number
  issues: string[]
  timestamp: number
}

export interface Stats {
  total_workouts: number
  total_reps: number
  total_minutes: number
  total_calories: number
  streak_days: number
  best_scores: Record<string, number>
  recent: WorkoutRecord[]
  achievements: { code: string; unlocked_at: string }[]
}
