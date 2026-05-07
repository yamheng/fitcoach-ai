"""课程库：动作定义、角度阈值、卡路里系数等静态数据。"""
from fastapi import APIRouter

router = APIRouter(prefix="/api/exercises", tags=["exercises"])

EXERCISES = [
    {
        "id": "squat",
        "name": "深蹲",
        "emoji": "🏋️",
        "description": "下蹲时膝盖不超过脚尖，大腿下到与地面平行。",
        "difficulty": 1,
        "calories_per_rep": 0.32,
        "target_reps": 15,
        "tips": ["双脚与肩同宽", "膝盖朝向脚尖", "下蹲时挺胸收腹"],
        "primary_muscles": ["股四头肌", "臀大肌"],
        "angle_rules": {"knee_down": 100, "knee_up": 160, "hip_down": 100},
    },
    {
        "id": "pushup",
        "name": "俯卧撑",
        "emoji": "💪",
        "description": "身体保持一条直线，下放至肘关节约 90°。",
        "difficulty": 2,
        "calories_per_rep": 0.36,
        "target_reps": 10,
        "tips": ["手掌略宽于肩", "收紧核心避免塌腰", "肘部朝后下方"],
        "primary_muscles": ["胸大肌", "肱三头肌"],
        "angle_rules": {"elbow_down": 90, "elbow_up": 160},
    },
    {
        "id": "lunge",
        "name": "弓步蹲",
        "emoji": "🚶",
        "description": "一腿向前弓步，后腿下沉至膝盖接近地面。",
        "difficulty": 2,
        "calories_per_rep": 0.34,
        "target_reps": 12,
        "tips": ["前腿膝盖不超脚尖", "上身保持直立", "下降时核心收紧"],
        "primary_muscles": ["股四头肌", "臀大肌", "腘绳肌"],
        "angle_rules": {"front_knee_down": 95, "front_knee_up": 160},
    },
    {
        "id": "plank",
        "name": "平板支撑",
        "emoji": "🧘",
        "description": "保持身体呈一条直线，坚持时间越长越好。",
        "difficulty": 1,
        "calories_per_rep": 0.05,  # 按秒计
        "target_reps": 30,  # 秒
        "tips": ["肘部在肩下方", "不要塌腰或翘臀", "均匀呼吸"],
        "primary_muscles": ["核心", "肩部"],
        "angle_rules": {"body_line_tol_deg": 15},
        "is_hold": True,
    },
    {
        "id": "jumping_jack",
        "name": "开合跳",
        "emoji": "🤸",
        "description": "双脚打开的同时双手举过头顶，跳跃并合拢。",
        "difficulty": 1,
        "calories_per_rep": 0.20,
        "target_reps": 30,
        "tips": ["落地缓冲，屈膝", "保持节奏", "手臂充分打开"],
        "primary_muscles": ["全身", "心肺"],
        "angle_rules": {"arm_up": 150, "arm_down": 30},
    },
]


@router.get("")
def list_exercises():
    return EXERCISES


@router.get("/{exercise_id}")
def get_exercise(exercise_id: str):
    for ex in EXERCISES:
        if ex["id"] == exercise_id:
            return ex
    return {"error": "not found"}
