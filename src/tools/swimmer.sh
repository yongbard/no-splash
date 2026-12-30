#!/bin/bash
# 선수 몸 만들기. data/raw/rb 에 Rocketbox 원본이 있어야 한다. 실행: bash src/tools/swimmer.sh m
/c/Users/USER/tools/blender-5.3.0-windows-x64/blender.exe -b --factory-startup --python-exit-code 1 --python src/tools/swimmer.py -- "$1"
