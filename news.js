import axios from "axios";
import { getCache } from "./cache.js";
import OpenAI from "openai";

// NHK ニュース 主要ニュースの RSS (API キー不要)
// NewsAPI の top-headlines?country=jp は日本の記事を返さなくなった (status: ok, totalResults: 0) ため置き換えた。
const NEWS_RSS_URL = "https://www.nhk.or.jp/rss/news/cat0.xml";

export async function getNews(chatGptApiKey) {
  try {

    // ニュースデータの取得
    const items = await getCache("nhk-news", async () => {
      const response = await axios.get(NEWS_RSS_URL, { responseType: "text", timeout: 30 * 1000 });
      return parseRssItems(response.data);
    }, 0, 0, 0, 0, 30);
    if (items.length === 0) {
      throw new Error("ニュース記事を取得できませんでした。");
    }

    // ニュースデータを整形
    const articles = items.map((item) => {
      return {
        title: toHalfWidth(item.title),
        description: toHalfWidth(item.description),
        url: item.link,
        image: null,
      };
    });

    // ニュースの要約を作成
    const summary = await getCache("chatgpt-news", async () => {
      return summarize(chatGptApiKey, items);
    }, 0, 0, 0, 1, 0);

    return {
      articles: articles,
      summary: summary === null ? undefined : toHalfWidth(summary)
    };
  } catch (e) {
    console.log("ERROR: failed to retrieve news articles.");
    console.log(e);
    return {
      articles: [{
        title: `${e}`,
        description: "",
        url: null,
        image: null
      }],
      error: `${e}`
    };
  }
}

// RSS 2.0 の <item> から title, link, description を取り出す
function parseRssItems(xml) {
  const text = (item, tag) => {
    const m = new RegExp(`<${tag}(?:\\s[^>]*)?>([\\s\\S]*?)</${tag}>`).exec(item);
    if (m === null) {
      return null;
    }
    return m[1]
      .replace(/^\s*<!\[CDATA\[([\s\S]*?)\]\]>\s*$/, "$1")
      .replace(/&lt;/g, "<").replace(/&gt;/g, ">").replace(/&quot;/g, "\"").replace(/&#39;|&apos;/g, "'")
      .replace(/&amp;/g, "&")
      .trim();
  };
  return [...xml.matchAll(/<item(?:\s[^>]*)?>([\s\S]*?)<\/item>/g)]
    .map((m) => ({
      title: text(m[1], "title"),
      link: text(m[1], "link"),
      description: text(m[1], "description"),
    }))
    .filter((item) => item.title !== null && item.title.length > 0);
}

// ChatGTP によるニュースの要約
async function summarize(apiKey, articles) {
  if (articles.length === 0 || !apiKey) {
    return null;
  }
  try {
    const openai = new OpenAI({ apiKey: apiKey });
    const completion = await openai.chat.completions.create({
      messages: [
        {
          role: "system",
          content: "あなたは著名な小説家です。" +
            "次の複数の記事を総括的に要約し、何があったかの文章を150文字程度で作成してください。" +
            "天気や交通情報、社会的に重要なニュースを優先しなければなりません。スポーツや芸能の優先度は低くしてください。" +
            "前口上やあなたの意見は不要です。"
        },
        {
          role: "user",
          content: articles.filter(a => a.description !== null).map(a => a.description.replace(/\s+/g, " ")).join("\n")
        }
      ],
      model: "gpt-4o"
    });
    return completion.choices[0].message.content.trim();
  } catch (e) {
    if (e.code === "insufficient_quota") {
      console.error(new Date().toLocaleString("ja-JP") + " WARN: " + e);
    } else {
      console.error(new Date().toLocaleString("ja-JP") + " OpenAI", e);
    }
    return null;
  }
}

function toHalfWidth(str) {
  // 全角カナ文字と半角カナ文字の対応表を作成
  let kanaMap = {
    ガ: "ｶﾞ",
    ギ: "ｷﾞ",
    グ: "ｸﾞ",
    ゲ: "ｹﾞ",
    ゴ: "ｺﾞ",
    ザ: "ｻﾞ",
    ジ: "ｼﾞ",
    ズ: "ｽﾞ",
    ゼ: "ｾﾞ",
    ゾ: "ｿﾞ",
    ダ: "ﾀﾞ",
    ヂ: "ﾁﾞ",
    ヅ: "ﾂﾞ",
    デ: "ﾃﾞ",
    ド: "ﾄﾞ",
    バ: "ﾊﾞ",
    ビ: "ﾋﾞ",
    ブ: "ﾌﾞ",
    ベ: "ﾍﾞ",
    ボ: "ﾎﾞ",
    パ: "ﾊﾟ",
    ピ: "ﾋﾟ",
    プ: "ﾌﾟ",
    ペ: "ﾍﾟ",
    ポ: "ﾎﾟ",
    ヴ: "ｳﾞ",
    ヷ: "ﾜﾞ",
    ヺ: "ｦﾞ",
    ア: "ｱ",
    イ: "ｲ",
    ウ: "ｳ",
    エ: "ｴ",
    オ: "ｵ",
    カ: "ｶ",
    キ: "ｷ",
    ク: "ｸ",
    ケ: "ｹ",
    コ: "ｺ",
    サ: "ｻ",
    シ: "ｼ",
    ス: "ｽ",
    セ: "ｾ",
    ソ: "ｿ",
    タ: "ﾀ",
    チ: "ﾁ",
    ツ: "ﾂ",
    テ: "ﾃ",
    ト: "ﾄ",
    ナ: "ﾅ",
    ニ: "ﾆ",
    ヌ: "ﾇ",
    ネ: "ﾈ",
    ノ: "ﾉ",
    ハ: "ﾊ",
    ヒ: "ﾋ",
    フ: "ﾌ",
    ヘ: "ﾍ",
    ホ: "ﾎ",
    マ: "ﾏ",
    ミ: "ﾐ",
    ム: "ﾑ",
    メ: "ﾒ",
    モ: "ﾓ",
    ヤ: "ﾔ",
    ユ: "ﾕ",
    ヨ: "ﾖ",
    ラ: "ﾗ",
    リ: "ﾘ",
    ル: "ﾙ",
    レ: "ﾚ",
    ロ: "ﾛ",
    ワ: "ﾜ",
    ヲ: "ｦ",
    ン: "ﾝ",
    ァ: "ｧ",
    ィ: "ｨ",
    ゥ: "ｩ",
    ェ: "ｪ",
    ォ: "ｫ",
    ッ: "ｯ",
    ャ: "ｬ",
    ュ: "ｭ",
    ョ: "ｮ",
    "。": "｡",
    "、": "､",
    ー: "ｰ",
    "「": "｢",
    "」": "｣",
    "・": "･",
    "　": " ",
  };
  let fullWidthKanaRegex = new RegExp(
    "[" + Object.keys(kanaMap).join() + "]",
    "g"
  );

  if (str === null) {
    return "";
  }
  return str
    .replace(/[！-～]/g, (char) => {
      // 全角英数字・記号を半角に変換
      return String.fromCharCode(char.charCodeAt(0) - 0xfee0);
    })
    .replace(/　/g, " ") // 全角スペースを半角スペースに変換
    .replace(fullWidthKanaRegex, (c) => kanaMap[c])
    .replace(/゛/g, "ﾞ")
    .replace(/゜/g, "ﾟ")
    .replace(/”/g, '"')
    .replace(/’/g, "'")
    .replace(/‘/g, "'")
    .replace(/“/g, '"')
    .replace(/・/g, "･")
    .replace(/〜/g, "~")
    .replace(/[\u3099]/g, "") // 結合文字の濁点を削除
    .replace(/[\u309A]/g, ""); // 結合文字の半濁点を削除
}
