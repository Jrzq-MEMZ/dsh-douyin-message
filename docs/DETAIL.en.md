# Douyin messages

A DeepSeek Harness plugin that takes over one-to-one Douyin direct messages. Its settings page lives under **Settings → Douyin messages**.

## What it does

- **Sign-in**: show the official QR code directly in the settings page, or import an existing browser cookie. When Douyin asks for its security check, the official verification page is embedded so you can drag the slider in place; if it cannot be embedded, open it in a tab and this page continues automatically. SMS and password second factors are supported.
- **Web send channel**: when the protocol send is blocked by Douyin risk control (10509), sign in to the Douyin web client in a headless browser and let the page send for real (open conversation, type, press Enter). The QR code and a mirrored page (clickable and typeable for auxiliary verification) are shown in settings. The send channel can be auto (web first, protocol fallback), protocol-only or web-only. On a Docker container, install Chromium.
- **Environment check**: runtime version, data-directory write access, SDK loadability, network reachability, account connection, model service and automation configuration, each with a fix hint.
- **Model and persona**: reuses the model providers and models already configured in DSH (no API key is stored here), including the model's **thinking effort** (Off / Low / High / Max when the model supports it). A model connectivity test is included. Persona and reply style are editable.
- **Contacts**: pulls friends and stranger conversations with unread counts and last messages, and lets you tick the contacts to auto-chat with. Per-contact conversation preview, history import and manual send. If Douyin rejects the conversation-list endpoint, the plugin falls back to locally seen recent DMs and manual numeric-uid entry.
- **Auto chat**: all-day mode, or a daily window that sends one opener at the window start, replies inside the window, and sends a closing notice at the window end. Supports overnight windows, reply pacing, reply length and de-duplication.
- **Long-term memory**: conversations are compressed into a summary plus key facts, automatically on a message threshold or manually; later replies include that memory.

## Usage

1. Run the environment check and fix anything reported.
2. Sign in (QR or cookie); complete the auxiliary verification in the page when asked.
3. Pick a provider and model, edit the persona, and test the model.
4. Refresh contacts and tick the people to auto-chat with.
5. Choose all-day or window mode, write the opener and closing notice, enable auto chat and save.
6. Review generated memories, or compress a conversation manually.

## Data and security

Everything is stored under `$DSH_HOME/douyin-message/`. The login session (including cookies) is written only to local files with mode 0600 and never appears in logs, HTTP responses or the settings page. The plugin registers only same-origin loopback HTTP routes and validates Host/Origin on every request.

## Limitations

- Built on the third-party `@alemonjs/douyin` (MIT) desktop-IM implementation. Douyin protocol or risk-control changes can break sign-in or sending; upgrade that dependency in the plugin directory.
- Douyin may reject the private-message data channel shared by conversation listing and sending (for example `unexepcted session length`). Receiving over the WS link still works; the plugin falls back to locally seen DMs and manual uid entry, and the environment check reports that channel explicitly.
- Douyin's stranger rule allows only one text message before the peer replies or follows you. On a block (`checkCode=10509`) the plugin marks the contact as send-blocked and pauses auto replies for 2 hours; an incoming message or the manual “clear send block” action lifts it. If the official Douyin app also cannot send, the account itself is rate-limited and needs time or official handling.
- Group chats are never auto-replied; only one-to-one messages are handled.
- No official verification is bypassed: QR, slider and SMS are all completed by you.
- Auto chat sends real messages. Use it only on accounts you control and respect the platform rules.
- Nothing is sent while the DSH host is stopped; after it starts again, today's unsent window opener is sent late.
