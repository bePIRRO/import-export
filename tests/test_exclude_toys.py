import re

import pytest

import tracker


def excluded(title):
    t = tracker.norm(title)
    return any(re.search(x, t, re.I) for x in tracker.DEFAULT_EXCLUDE)


TOYS = [
    "ミニカー ホイール 1/64 ワーク エモーション",
    "ミニチュア ホイール BBS RS 1/24",
    "トミカ ホイール 交換 ルーフ",
    "TOMICA ホイール カスタム",
    "ホットウィール ワーク ホイール",
    "Hot Wheels RAYS TE37",
    "ミニ四駆 ホイール 軽量 アルミ",
    "ダイキャスト 1/18 BBS ホイール",
    "diecast model wheel 1:43",
    "ホイール フィギュア 食玩 ガチャ",
    "チョロQ ホイール付き",
    "玩具 ホイール 当時物",
    "ラジコン用 ホイール 1/10 ドリフト",
    "プラモデル ホイール パーツ",
]

REAL_WHEELS = [
    "BBS RS 17インチ 7J +42 5H 114.3 鍛造 4本セット",
    "SSR STAR FORMULA 14インチ 7J+8 4H-114.3 中古2本",
    "RAYS VOLK RACING TE37 18インチ 9.5J +22 5/114.3 4本",
    "WORK EMOTION CR 2P 17インチ 5/100 5/114.3 2本",
    "ヨコハマ 245/40R20 8.5J +45 5穴 114.3 ホイール4本セット",
    "ホットスタッフ クロススピード 15インチ 4/100",
]


@pytest.mark.parametrize("title", TOYS)
def test_toys_and_miniatures_are_excluded(title):
    assert excluded(title), title


@pytest.mark.parametrize("title", REAL_WHEELS)
def test_real_wheels_are_not_excluded(title):
    assert not excluded(title), title
