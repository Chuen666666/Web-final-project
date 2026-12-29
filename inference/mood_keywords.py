"""Mood Meter cue groups in row-major order, excluding neutral."""

import re


# Short, generic self-reports complement the contextual examples for each non-neutral class.
CUES = (
    '憤怒 生氣 氣憤 火大 憤慨 暴怒 惱火 發怒 氣炸 怒火 抓狂 激怒',
    '焦慮 害怕 恐慌 擔心 惶恐 心慌 焦急 不安 憂慮 焦躁 擔憂 提心吊膽',
    '驚喜 驚訝 驚奇 沒想到 吃驚 意外 竟然 居然 難以置信 料到 驚呆 不敢相信',
    '興奮 激動 亢奮 迫不及待 歡呼 雀躍 振奮 熱血 狂喜 歡騰 躍躍欲試 心潮澎湃',
    '煩躁 心煩 不耐煩 煩人 煩悶 厭煩 厭倦 煩死 煩透 不爽 受不了 心浮氣躁',
    '緊張 忐忑 拘謹 怯場 侷促 冒汗 口吃 手心 冷汗 坐立難安 繃緊 如坐針氈',
    '愉快 輕快 愉悅 好心情 心情好 心情不錯 有趣 開朗 輕盈 心情很好 快活 愜意',
    '開心 快樂 高興 歡喜 歡樂 欣喜 喜悅 幸福 樂壞 歡欣 笑容 笑開懷',
    '悲傷 傷心 難過 哀傷 悲痛 想念 心痛 流淚 難受 鼻酸 眼淚 不捨',
    '失落 失望 落寞 遺憾 掃興 空虛 低落 惋惜 落空 悵然 可惜 失意',
    '平靜 平和 寧靜 沉靜 過得平淡 安靜 心如止水 平淡 平穩 祥和 平常心 淡然',
    '滿足 滿意 成就感 充實 值得 自豪 欣慰 收穫 知足 圓滿 踏實 有成就',
    '沮喪 灰心 喪氣 挫敗 絕望 無助 無望 洩氣 沒信心 自責 一事無成 心灰意冷',
    '疲倦 疲憊 好累 很累 累壞 累死 疲勞 想睡 無力 筋疲力盡 睏倦 沒力氣',
    '放鬆 舒服 悠閒 輕鬆 愜意 舒適 舒暢 自在 慵懶 清閒 紓壓 休息',
    '安心 放心 安穩 安全感 如釋重負 鬆了口氣 鬆一口氣 寬心 安定 安全 放下心 心安',
)
NEGATION = re.compile(
    r'(?:沒有|不再|不會|不曾|不|沒|並非|無法|未曾|不是|毫無)(?:感到|覺得|那麼|這麼|特別|很|太|再|真的|怎麼|一點)*$'
)


def supports(text, label):
    for term in CUES[label].split():
        start = text.find(term)
        while start >= 0:
            if not NEGATION.search(text[max(0, start - 12) : start]):
                return True
            start = text.find(term, start + len(term))
    return False
