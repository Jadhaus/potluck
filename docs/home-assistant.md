# Potluck in Home Assistant

Potluck can put what's due on a to-do list in Home Assistant. Tick something off there and it's logged in Potluck. Do it in Potluck and it leaves the list. It can also use Home Assistant's temperature and humidity sensors. Use either one, or both.

## The to-do list

- **It lists what's ready today for everyone here:** water, fertilizer, water changes and moss pole care, with the room and how the soil should feel first. Pests and diseases stay in Potluck, because what comes next depends on what you see.
- **Ticking logs the care today,** as "in Home Assistant". Home Assistant doesn't say who ticked it.
- **Unticking takes that back.** What's ticked stays on the list until the next day, so a slip is easy to undo.
- **Deleting an item logs nothing.** It comes back while it's still due.
- **It checks every 30 seconds,** both ways.
- **It only touches items it added,** but give it a list of its own anyway.

## Room sensors

- **Choose them in Potluck,** under **Settings**, **Room sensors**: one for temperature and one for humidity in each indoor room. Nothing is linked by itself.
- **Each plant's details show its room's readings,** and say when the room is colder or drier than that plant likes.
- **Watering dates change a little** in warm, cool, dry or humid rooms, and say why. The [care guide](care-guide.md#fitting-the-days-to-a-pot) has the amounts, which are Potluck's estimates. A number you set yourself never changes.
- **It reads them every hour,** and uses the last week from Home Assistant's history. If a sensor is quiet for a day, Potluck stops using it until it's back.
- **Soil moisture sensors aren't used yet** ([#40](https://github.com/Jadhaus/potluck/issues/40)).

## Setting it up

You need Home Assistant on a network your [home server](home-server.md) can reach.

1. In Home Assistant, choose **Settings**, **Devices & services**, **Add integration**, then **Local to-do**. Name the list `Potluck`.
2. Under **Settings**, **People**, **Users**, add a user named `Potluck`. Leave **Administrator** off, and turn on **Can only log in from the local network**.
3. Sign in as that user in a private window. Choose its name, then **Security**, and make a **long-lived access token**. It lasts 10 years.
4. Put these in `deploy/.env`, then [update](home-server.md#update-it):

   ```text
   HOME_ASSISTANT_URL=http://homeassistant.local:8123
   HOME_ASSISTANT_TOKEN=the token
   HOME_ASSISTANT_LIST=todo.potluck
   ```

   For room sensors only, skip steps 1 and 6 and leave `HOME_ASSISTANT_LIST` empty.

   If the server can't find `homeassistant.local`, which is common inside Docker, use Home Assistant's IP address.

5. Check that Potluck's log says `to-do list up to date` and `room readings up to date`. If it says it couldn't, the reason is beside it.
6. Add a **To-do list** card for it to a dashboard.

## Automations

The list is an ordinary one, so nothing here is special to Potluck:

- **How much is due** is the state of `todo.potluck`.
- **When something becomes due or is done,** use the to-do list triggers for an item added or completed.
- **To mark something done,** use the `todo.update_item` action with its status set to completed.

## How it's kept safe

- **Potluck connects to Home Assistant, never the other way round,** so nothing new is open on your server.
- **The token can control your home.** Home Assistant has no smaller permission than an ordinary user, so whoever has the token can use your lights, locks and anything else that user can. Potluck only ever uses the to-do list and reads sensors. Keep the token in `deploy/.env`, which Git ignores.
- **On your home network the token is sent unencrypted,** unless Home Assistant's address starts with `https`.
- The token isn't in Potluck's backups, its log or **Your data**.

## Stopping it

Clear all three settings and update. Then remove the user in Home Assistant, which also ends its token, and the list if you like.
