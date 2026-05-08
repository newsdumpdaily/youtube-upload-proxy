const express = require('express');
const { google } = require('googleapis');
const axios = require('axios');

const app = express();
app.use(express.json());

const PORT = process.env.PORT || 8080;
const PROXY_SECRET = process.env.PROXY_SECRET || '';

function getYouTubeClient() {
  const oauth2Client = new google.auth.OAuth2(
    process.env.YT_CLIENT_ID,
    process.env.YT_CLIENT_SECRET,
    'https://oauth2.googleapis.com/token'
  );
  oauth2Client.setCredentials({ refresh_token: process.env.YT_REFRESH_TOKEN });
  return google.youtube({ version: 'v3', auth: oauth2Client });
}

app.get('/', (req, res) => res.send('OK'));

app.post('/upload', async (req, res) => {
  if (PROXY_SECRET && req.headers['x-secret'] !== PROXY_SECRET) {
    return res.status(401).json({ error: 'unauthorized' });
  }

  const { video_url, title, description, tags, privacy } = req.body;
  if (!video_url) return res.status(400).json({ error: 'video_url is required' });

  try {
    // Stream video from Shotstack URL directly into YouTube upload — no buffering
    const videoStream = await axios({ url: video_url, method: 'GET', responseType: 'stream' });

    const youtube = getYouTubeClient();
    const response = await youtube.videos.insert({
      part: ['snippet', 'status'],
      requestBody: {
        snippet: {
          title: (title || 'Daily Tech News').substring(0, 100),
          description: description || '',
          tags: tags ? tags.split(',').map(t => t.trim()) : [],
          categoryId: '28'
        },
        status: {
          privacyStatus: privacy || 'private',
          selfDeclaredMadeForKids: false
        }
      },
      media: {
        mimeType: 'video/mp4',
        body: videoStream.data
      }
    });

    return res.json({ video_id: response.data.id });
  } catch (err) {
    console.error(err.message);
    return res.status(500).json({ error: err.message });
  }
});

app.listen(PORT, () => console.log(`Proxy running on port ${PORT}`));
