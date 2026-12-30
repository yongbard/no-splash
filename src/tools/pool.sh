#!/bin/bash
# 수영장 만들고 빛 굽기. 실행: bash src/tools/pool.sh 512 4096
/c/Users/USER/tools/blender-5.3.0-windows-x64/blender.exe -b --python-exit-code 1 --python src/tools/pool.py -- "${1:-512}" "${2:-4096}"
