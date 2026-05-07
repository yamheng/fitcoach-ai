"""Entry point.
Local:    python run.py
Render:   uvicorn app.main:app --host 0.0.0.0 --port $PORT
"""
import os

import uvicorn

if __name__ == "__main__":
    port = int(os.environ.get("PORT", "8000"))
    # reload 仅在开发中启用；PORT 由云平台注入时视为生产
    reload = "PORT" not in os.environ
    uvicorn.run(
        "app.main:app",
        host="0.0.0.0",
        port=port,
        reload=reload,
    )
