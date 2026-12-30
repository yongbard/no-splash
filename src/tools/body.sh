#!/bin/bash
# 선수 몸 만들기. data/raw 에 MPFB 와 MakeHuman 자료가 있어야 한다. 실행: bash src/tools/body.sh m
export BLENDER_USER_RESOURCES="$(cygpath -m "$PWD")/data/raw/blender"
/c/Users/USER/tools/blender-5.3.0-windows-x64/blender.exe -b --python-exit-code 1 --python src/tools/body.py -- "$1"
