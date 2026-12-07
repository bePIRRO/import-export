import copy
import json
from pathlib import Path

import tracker

WATCHLIST = Path(__file__).resolve().parent.parent / "watchlist.json"

SSR14 = "深リム 当時物 旧車 SSR STAR FORMULA\u300014インチ\u30007J+8(実測)\u30004H-114.3\u3000中古2本 メッシュ"
SSR_GROUP = "SSR Type-C / GTV01 / Formula"


def _raw():
    return json.loads(WATCHLIST.read_text(encoding="utf-8"))


def _compiled(groups):
    for g in groups:
        tracker.compile_group(g)
    return groups


def _groups():
    return _compiled(_raw())


def test_ssr_star_formula_14_not_bbs():
    # Titolo reale di Yahoo s1222537270 (visto dal vivo il 2026-12-07)
    g = tracker.assign_group(_groups(), SSR14)
    assert g is not None
    assert not g["name"].startswith("BBS")
    assert g["name"] == SSR_GROUP


# --- proposte di docs/superpowers/watchlist-proposals.md, applicate in memoria
# su una copia profonda (watchlist.json non viene modificato) -------------------
GEN = ["Work generico", "Rays generico 当時物", "SSR generico 当時物", "BBS generico 鍛造",
       "Deep rim / 3 pezzi vintage", "Forged 1P generico", "Volk Racing TE37", "Work Equip", "Work Euroline"]
ACC = [r"^(?!.*(インチ|[0-9]\s*J|PCD)).*(センター\s*(キャップ|プレート)|ホイール\s*キャップ)",
       r"ハブリング|ロックナット",
       r"カタログ|ポスター|広告|額付き|ホイールスタンド|ディスプレ[イィ]"]
SPAM = r"(?<!車)検\s*[\(（].*(SSR|BBS|RAYS|WORK|ENKEI|ワーク|レイズ|エンケイ)"


def _with(**edits):
    """edits: nome gruppo -> dict di campi (exclude/must/any); 'exclude' si accoda, gli altri sostituiscono."""
    gs = copy.deepcopy(_raw())
    for g in gs:
        for k, v in edits.get(g["name"], {}).items():
            g[k] = g.get(k, []) + v if k == "exclude" else v
    return _compiled(gs)


def _name(gs, title):
    g = tracker.assign_group(gs, title)
    if g is None:
        return None
    n = tracker.norm(title)
    return "EXCL" if any(rx.search(n) for rx in g["_ex"]) else g["name"]


def test_proposal_c1_accessories_but_not_wheels_with_caps_mentioned():
    gs = _with(**{n: {"exclude": ACC} for n in GEN})
    assert _name(gs, "RAYS TE37 センターキャップ VOLK RACING") == "EXCL"
    assert _name(gs, "MARIO マリオ 3ピース ホイール 深リム 旧車 昭和 当時物 広告 A4 額付き") == "EXCL"
    # ruote vere che citano il cappuccio: devono restare
    assert _name(gs, "work 当時物 ワークユーロライン ディッシュホイール pcd100 センターキャップ無し 深リム") == "Work Euroline"
    assert _name(gs, "RAYS VOLK RACING TE37SB SR 17インチ 6.5J +37 6H 139.7 4本セット センターキャップ・ナット") == "Volk Racing TE37"
    assert _name(gs, SSR14) == SSR_GROUP


def test_proposal_c9_spam_requires_literal_paren_after_ken():
    gs = _with(**{n: {"exclude": [SPAM]} for n in GEN})
    assert _name(gs, "加工鉄ホイール 7J 8J 114.3 当時物 深リム 4本 検( ハヤシ テクノ ワーク スピードスター)") == "EXCL"
    # 車検 e 検 senza parentesi non devono far scartare
    assert _name(gs, "車検対応 SSR STAR FORMULA 14インチ 6J 4H メッシュ") == SSR_GROUP
    assert _name(gs, "車検OK BBS RS 17インチ 7J 鍛造 メッシュ") not in (None, "EXCL")
    assert _name(gs, "車検 SSR スピードスター ホイール 14インチ 当時物") not in (None, "EXCL")
    assert _name(gs, SSR14) == SSR_GROUP


KIWAMI_C3 = {"Work Emotion CR Kiwami": {
    "must": ["(?<![A-Za-z])WORK(?![A-Za-z])|ワーク", "EMOTION|エモーション|KIWAMI|キワミ"],
    "any": ["KIWAMI|キワミ|(?<!至)極"],
    "exclude": ["至極|SHIGOKU"]}}


def test_proposal_c3_kiwami_variants():
    gs = _with(**KIWAMI_C3)
    assert _name(gs, "WORK 極 9.5 ±0 ウルトラディープテーパー 希少パールホワイト 5/114.3 kiwami 2本") == "Work Emotion CR Kiwami"
    assert _name(gs, "WORK EMOTION CR Kiwami 17インチ 5穴 2本セット") == "Work Emotion CR Kiwami"
    # 至極 non e' Kiwami
    assert _name(gs, "WORK エモーション CR 至極 18インチ×9J +38 5-114.3 ワーク ホイール EMOTION CR SHIGOKU") != "Work Emotion CR Kiwami"
    # WORK generico con 極 ma senza EMOTION/KIWAMI non entra nel gruppo Kiwami
    assert _name(gs, "WORK ワーク LS105 極上 18インチ 7J") != "Work Emotion CR Kiwami"


def test_proposal_c4_c5_c6_c7_c8():
    gs = _with(**{
        "Techno Speed / Advanti / Rodio": {"exclude": ["T66-F|T66F"]},
        "BBS RZ": {"exclude": ["ヤリス"]},
        "Forged 1P generico": {"exclude": [r"鍛造並み?|鍛造風|MAT製法"]},
        "BBS generico 鍛造": {"must": ["(?<![A-Za-z])BBS(?![A-Za-z])|ビービーエス", "ホイール|ホイル|WHEEL|インチ|[0-9]J|PCD"]},
        "SSR generico 当時物": {"must": ["(?<![A-Za-z])SSR(?![A-Za-z])|エスエスアール", "ホイール|ホイル|WHEEL|インチ|[0-9]J|PCD"]},
    })
    assert _name(gs, "TWS ティーダブリューエス T66-F ホイール 1本 17×9.0J 5/114.3") == "EXCL"
    assert _name(gs, "TWS Motorsport RS317 アルミ鍛造1ピースホイール 4本 17インチ") == "Techno Speed / Advanti / Rodio"
    assert _name(gs, "トヨタ GRヤリス RZ ハイパフォーマンス 純正 BBS 鍛造ホイール 18インチ") != "BBS RZ"
    assert _name(gs, "BBS RZ ホイール 鍛造 18インチ 5H") == "BBS RZ"
    assert _name(gs, "BBS【富山】PCD100 スバル純正 BRZ 軽量/鍛造 中古4本") == "BBS generico 鍛造"
    assert _name(gs, "当時物 SSR マーク1 4本セット PCD110 5h 175/60R14") == "SSR generico 当時物"
    assert _name(gs, SSR14) == SSR_GROUP
