# Desktop to Phone

This project is a small web app for sending text, files, and messages from a desktop browser to a phone browser over a shared server.

## Features

- Real-time messaging between desktop and phone
- File uploads
- Simple passcode-based authentication
- Works with a public server such as Render

## Requirements

- Node.js 18+
- npm
- A GitHub repository
- A Render account

## Run locally

1. Install dependencies:
   ```bash
   npm install
   ```
2. Set a secret passcode:
   ```bash
   export SECRET_PASSCODE="your-strong-passcode"
   ```
3. Start the server:
   ```bash
   npm start
   ```
4. Open the app in your browser:
   - Desktop UI: http://localhost:3000/
   - Phone UI: http://localhost:3000/phone.html

## Deploy on Render

### 1) Push the repo to GitHub
Make sure your project is pushed to a GitHub repository.

### 2) Create a Render Web Service
1. In Render, click New + and choose Web Service.
2. Connect your GitHub repository.
3. Select the repository and use these settings:
   - Build Command: `npm install`
   - Start Command: `npm start`
   - Root Directory: `.`

### 3) Add environment variables
In Render, add the following environment variable:

- `SECRET_PASSCODE`: a strong secret passcode that both the desktop and phone will use

Render will also set `PORT` automatically for you.

### 4) Deploy
Click Deploy Web Service. After deployment, Render will give you a public URL such as:

```text
https://your-app-name.onrender.com
```

You can open:

- `https://your-app-name.onrender.com/`
- `https://your-app-name.onrender.com/phone.html`

## Keep it alive with cron jobs

Render free web services can sleep when they are idle. To keep the app awake, schedule a small HTTP ping every 10–15 minutes.

### Example cron job
Use a service such as Render Cron Jobs, cron-job.org, or UptimeRobot to call

### Recommended schedule
- Every 10 minutes
- Or every 15 minutes if you want fewer requests

## Security notes

- Use a strong `SECRET_PASSCODE`
- Do not share your passcode publicly
- If you use the app over the internet, keep the passcode private
