const { verifyKey } = require("discord-interactions");

export const config = {
  api: {
    bodyParser: false,
  },
};

async function getRawBody(req) {
  const chunks = [];
  for await (const chunk of req) {
    chunks.push(typeof chunk === "string" ? Buffer.from(chunk) : chunk);
  }
  return Buffer.concat(chunks);
}

async function getTikTokFollowers(username) {
  const cleanUser = username.replace(/^@/, "");
  const res = await fetch(`https://www.tiktok.com/@${cleanUser}`, {
    headers: {
      "User-Agent":
        "Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/122.0.0.0 Safari/537.36",
    },
  });
  if (!res.ok) return null;
  const html = await res.text();
  const match = html.match(
    /<script id="__UNIVERSAL_DATA_FOR_REHYDRATION__" type="application\/json">(.*?)<\/script>/
  );
  if (!match) return null;

  const data = JSON.parse(match[1]);
  const userInfo = data?.__DEFAULT_SCOPE__?.["webapp.user-detail"]?.userInfo;
  if (!userInfo) return null;

  return {
    nickname: userInfo.user.nickname,
    followers: userInfo.stats.followerCount,
    likes: userInfo.stats.heartCount,
  };
}

module.exports = async (req, res) => {
  if (req.method !== "POST") {
    return res.status(405).send("Method Not Allowed");
  }

  const signature = req.headers["x-signature-ed25519"];
  const timestamp = req.headers["x-signature-timestamp"];
  const rawBody = await getRawBody(req);

  const isValid = await verifyKey(
    rawBody,
    signature,
    timestamp,
    process.env.DISCORD_PUBLIC_KEY
  );
  if (!isValid) {
    return res.status(401).send("Invalid request signature");
  }

  const interaction = JSON.parse(rawBody.toString("utf8"));

  if (interaction.type === 1) {
    return res.status(200).json({ type: 1 });
  }

  if (interaction.type === 2 && interaction.data.name === "follow") {
    const username = interaction.data.options[0].value;
    try {
      const info = await getTikTokFollowers(username);
      if (!info) {
        return res.status(200).json({
          type: 4,
          data: { content: `Không thể lấy dữ liệu cho **@${username}**.` },
        });
      }
      return res.status(200).json({
        type: 4,
        data: {
          embeds: [
            {
              title: `${info.nickname} (@${username.replace(/^@/, "")})`,
              color: 0xfe2c55,
              fields: [
                {
                  name: "Followers",
                  value: `**${info.followers.toLocaleString()}**`,
                  inline: true,
                },
                {
                  name: "Lượt thích",
                  value: `${info.likes.toLocaleString()}`,
                  inline: true,
                },
              ],
            },
          ],
        },
      });
    } catch {
      return res.status(200).json({
        type: 4,
        data: { content: "Đã có lỗi xảy ra khi kiểm tra TikTok." },
      });
    }
  }

  return res.status(400).send("Unknown interaction");
};
