import { google } from "googleapis";
import fs from "node:fs";
import { execa } from "execa";

const credentialsJsonString = process.env.JSON_CREDENTIALS;
const key = JSON.parse(credentialsJsonString);

/**
 * Push the freshly generated events json
 */
const pushEventFile = async () => {
    try {
        const cwd = "../gh-pages";
        await execa("git", ["config", "user.name", "Matthisbot"], { cwd });
        await execa("git", ["config", "user.email", "contact@mattleymusic.de"], { cwd });
        await execa("git", ["add", "--all"], { cwd });
        
        // Check if there are any changes to commit
        const { stdout: statusOutput } = await execa("git", ["status", "--porcelain"], { cwd });
        if (!statusOutput.trim()) {
            console.log("No changes to commit, skipping push.");
            return;
        }
        
        await execa("git", ["commit", "-m", "update events"], { cwd });
        console.log("Pushing to gh-pages...");
        await execa("git", ["push", "origin", "HEAD:gh-pages", "--force"], { cwd });
    } catch (e) {
        console.log(e.message);
        process.exit(1);
    }
};

// Load the service account key file (in case of local credentials.json)
// const keyFile = 'credentials.json';
// const key = JSON.parse(fs.readFileSync(keyFile));

// Specify the required scope
const SCOPES = ["https://www.googleapis.com/auth/calendar.readonly"];

// Create a JWT client to authorize the API call
const jwtClient = new google.auth.JWT(key.client_email, null, key.private_key, SCOPES);

// Authorize the client and make the API request
jwtClient.authorize(function (err) {
    if (err) {
        console.error("Authorization error:", err);
        return;
    }

    const calendar = google.calendar({ version: "v3", auth: jwtClient });

    // Specify parameters for calendar events list request
    const params = {
        calendarId: "99ebfacd872bfe9c5997ca8e697426abc51cd412dfe3c1cfd4cc125dcdbda871@group.calendar.google.com",
        // From this morning on, whatever time an entry has: that time is for planning, not when the night ends
        timeMin: `${new Date().toISOString().slice(0, 10)}T00:00:00Z`,
        maxResults: 10,
        singleEvents: true,
        orderBy: "startTime",
    };

    // Retrieve calendar events
    calendar.events.list(params, (err, res) => {
        if (err) {
            console.error("The API returned an error:", err);
            return;
        }

        const events = res.data.items;
        console.log(`Upcoming events: ${events.length}`);
        const formattedEvents = events.map((event) => {
            const start = event.start.dateTime || event.start.date;
            return {
                start,
                end: event.end?.dateTime || event.end?.date,
                summary: event.summary,
                location: event.location || "",
                description: event.description || "No notes available",
            };
        });
        // Convert the array of events to JSON
        const jsonOutput = JSON.stringify(formattedEvents, null, 2);

        // Write the JSON output to a file. An empty list is written too, otherwise the last event would stay online forever.
        const targetDir = "../gh-pages/assets/data";
        if (!fs.existsSync(targetDir)) fs.mkdirSync(targetDir, { recursive: true });
        fs.writeFileSync(`${targetDir}/upcoming-events.json`, jsonOutput);
        void pushEventFile();
    });
});
