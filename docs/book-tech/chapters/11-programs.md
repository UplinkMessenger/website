# 1. The programs and the layers

Uplink looks like one app, and for the person using it, it is one. Underneath, it is a family of programs written in five languages, each where its language does the job best, held together by a small number of clear boundaries. This chapter names them, shows how they connect, and then opens the biggest one, the app, to show how it is layered.

## The whole system at a glance

```
                       +-----------------------------+
                       |          The app            |   Dart / Flutter
                       |  screens, sockets, files    |   one codebase, six platforms
                       +-----------------------------+
                       |          The core           |   Rust: every rule,
                       |  chats . keys . network     |   the same on all six
                       +--+-----------+-----------+--+
          native calls    |           |           |   child processes
       +------------------+   +-------+------+    +------------------+
       |                      |              |                       |
 +-----v------+        +------v-----+  +-----v------+         +------v------+
 | Network    |        | Voice      |  | Platform   |         | Bridges     |
 | core (Rust)|        | library (C)|  | halves     |         | (Go), one   |
 | Direct,Tor,|        | noise, gain|  | Kotlin,    |         | per network |
 | VPN        |        | voice FX   |  | Swift, C++ |         +-------------+
 +------------+        +------------+  +------------+
                                |
             WebSocket hub      |   HTTPS
       <------------------------+------------------------->
 +-------------+     +----------------------+
 | Browser     |     |      The relay       |
 | extension   |---->|  hub . rooms . files |
 | (sign-ins)  |     |  accounts . names    |
 +-------------+     +----------------------+
```

| Program | Language | What it does |
|---|---|---|
| The app | Dart, on Flutter | Draws every screen, and does what only an app can: opens sockets and files, uses the camera and microphone, asks for permissions |
| The core | Rust | What Uplink knows and decides: conversations, friends, circles and spaces, the cryptography, the switchboard, search, and a database of its own. Loaded into the app |
| The relay | Dart, with nothing beyond Dart's own library | The hub devices sign in to; keeps sealed packets for devices that are away; rooms for circles and calls; account backups; usernames as hashes |
| The network core | Rust | The Direct route (built on iroh: QUIC with hole punching), Tor (Arti), the VPN's WireGuard tunnel |
| The voice library | C | Noise suppression (RNNoise, or DeepFilterNet where built with it), gain up to 200% with a soft limiter, the voice changer's effects |
| Platform halves | Kotlin, Swift, C++ | What only a platform can do: Android's texts and notifications, the Mac's Keychain and recorder, Windows' audio |
| The bridges | Go | One helper program per outside chat network: Signal, WhatsApp, Matrix, Messenger, Instagram, Slack, Discord, X, Google Messages |
| Uplink Admin | Dart, on Flutter | An app of its own for looking after circles and spaces, built from Uplink's own screens |
| The browser extension | TypeScript | Captures sign-ins to outside networks in your browser and syncs them, sealed, to your devices |

> **Architecture.** Only two boundaries matter for security: the app's own process (where keys live and things are sealed) and the network (where only sealed bytes travel). Every other program is either inside the first, like the core, the network core and the voice library, which are loaded into the app, or outside the second, like the relay, which never holds a key that opens a message.

### Libraries inside the app

Three libraries are loaded into the app and called directly. None of them is a separate process.

**The core** is the largest, and the app doesn't run without it. It holds the rules of everything in this book that happens on a device: what a message is, who may open it, which route it takes, what a circle's moderator may do. The app asks it, draws what it answers and carries out what it asks for. Chapter 5 is about how it works.

**The network core** is a different library, older and much smaller in scope. It offers a narrow C interface: start a node, open a framed stream to another node, start and stop Tor, bring up the VPN's tunnel. It carries bytes and decides nothing; who may link, what a frame means and when a phone's node is allowed to run are all decided in the core.[^1]

The network core is optional. A build without it simply has no Direct route, no Tor and no VPN of its own, and the rest of the app works. If it fails to load at run time, only those features are lost, and Settings says why.

> **Why it's built this way.** One library for the rules means each is written once and tested once, whichever platform it runs on and whatever draws the screens. Keeping the network core apart from it means the code that dials strangers' machines holds no keys to messages and makes no decisions.

**The voice library** sits inside WebRTC's own capture pipeline. It is handed the microphone ten milliseconds at a time, in place, before the audio is encoded with Opus. It runs on Android, Mac and Windows; each platform hooks it in differently but the C is the same.

### Helpers beside the app

The bridges are separate programs the app starts beside itself on a computer, one per network, each speaking JSON lines over its standard input and output. That keeps each network's protocol, and its dependencies and licence, out of the app. Most of the bridges are built on the mautrix family of bridges, which is why most of that repository is under the AGPL while the rest of Uplink is MIT.[^2]

On a Mac, Windows or Linux computer the helpers aren't part of the download. A helper is fetched when its network is first switched on, and it is run only if its SHA-256 and size are the ones written into that build of the app. An Android phone does the same since 0.14.12, so an update of the app no longer carries a program for every network. Part Seven has the details.

### The relay

The relay is the one program people don't run on their own device (though they can: anyone may host one, and a computer can host one from inside the app). It is written in Dart, deliberately with nothing beyond the language's standard library, so it is small to audit and easy to deploy. Its hub is a WebSocket that devices sign into with their key; around it sit plain HTTPS routes for files, invites, the marketplace and the rest. Part Four is about the relay in full.

### Uplink Admin

Uplink Admin is a second app made from the first. It depends on Uplink's code and shows Uplink's own screens, so a change made in it is the same signed change Uplink would make, but it starts only what looking after circles needs: the relay, the account's circles and spaces, the profile and the account. It has no friends' messages, notes or files. It signs in as one more device of an account that already exists, and keeps a folder of its own, so it and Uplink on the same computer never read or delete each other's things. It runs on a Mac, Windows and Linux, and in a browser. It also opens spaces a website made with the SDK, by their link and their owner's key.[^3]

### The extension

The extension exists because some networks can only be reached with a browser's sign-in cookies. Signing in once in your browser lets the extension seal those cookies with a key made from your account's recovery seed and keep the sealed blob on the relay, where every device of your account picks it up. The extension re-implements Uplink's account cryptography to do this, and connects to the hub as one more device of your account.[^4]

## Where the code lives

Uplink's main repository is the app, and since 24 December 2026 only the app. Eleven of its parts are public repositories of their own, each developed there and included in the main one at a pinned commit.[^5]

| Part | What it holds |
|---|---|
| The UI kit (Glacier) | The components every screen is drawn with |
| The icon sets | Every icon the app draws |
| The core | What Uplink knows and does, in Rust, with the Dart package that asks it and the worker a browser runs it in |
| The offline routes | The carrier interface every route meets, and the routes that need no internet: the local network, and LoRa through Meshtastic |
| The voice and video engine | Calls' WebRTC, the microphone's processing settings, a shared screen's sound, the leveller's arithmetic, and what a call's recording is made of |
| The plugin kit | The plugin format, reading and checking a plugin file, its phrase language, and the review signature |
| The relay | The server program |
| The network core | Direct, Tor, the VPN tunnel |
| The C voice library | Noise suppression, gain, the voice changer's effects |
| The plugins | The plugins that are files: packs in the plugin format, with two worked examples |
| The bridges | The Go helpers for outside networks, and how Telegram's own library is built |

Others stand beside the main one, which doesn't include them: the SDK for other people's apps and sites, Uplink Admin, the app that hosts a relay, the browser extension, the smart contracts, the website, and the documentation with both books.

> **Architecture.** What the main repository keeps is the app itself: the screens and the calls object behind them, what carries packets for the core (the relay's sockets, Direct and SMS), the services it asks for on each system, and the platform halves. Each split part was cut free of the app before it moved, so the app depends on it and not the other way round.

## Inside the app: the layers

The app is the largest program by far, and it has a simple shape once you see it.

```
 +--------------------------------------------------------------+
 |  Screens         conversations, spaces, settings, calls...   |
 +--------------------------------------------------------------+
 |  The calls object   "the conversations", "send this",        |
 |                     "mark read", "who am I"...               |
 +-----------+--------------+--------------+--------------------+
 | Android's | This device  | This device, | A computer paired  |
 | own side  | on its own   | with a linked| before 0.13.62, as |
 | (texts)   | (no texts)   | phone's texts| the phone's self   |
 +-----------+--------------+--------------+--------------------+
 |  The core                                                    |
 |    Features   friends . groups . circles . spaces . calls .  |
 |               notes . wallet . plugins . other networks      |
 |    Identity   account . keys . device names                  |
 |    Network    switchboard . sealing . own room               |
 |    Database   conversations . settings . search              |
 +--------------------------------------------------------------+
 |  The host   sockets and routes . secret store . files .      |
 |             camera . microphone . notifications              |
 +--------------------------------------------------------------+
```

### The screens ask one object

Every screen asks one object for what it needs: the list of conversations, a thread's messages, sending, marking read, the person's own number, a contact's photo. That object passes each request to whichever "answerer" is in charge on this device. The screens never know which one it is.

| On this device | Who answers the screens |
|---|---|
| An Android phone | Android itself for texts, through the phone's own SMS database, with Uplink's network around it for friends, circles and spaces |
| An iPhone, or a computer with no phone | The app alone: its own network, its own store, no texts |
| A page in a browser | The same as an iPhone, with the browser's own database for storage |
| A computer with an Android phone linked | The computer for everything of its own; the phone, across a sealed link, for its texts. Lists show both together |
| A computer paired before 0.13.62 that took on the phone's identity | The same split, with the computer's own network running under the phone's identity |

> **Key idea.** Changing the answerer changes how the app works while every screen stays the same. That is why a computer with a phone linked shows texts and one on its own doesn't, without a single screen being written twice.

Behind every one of them is the same core, so what a conversation is and what a tap does to it is the same on all of them. The answerer on an iPhone, a lone computer and a browser is the same code too, which speaks the same calls by the same names as Android's side. Only where it keeps things differs: a folder and the Keychain on Apple devices, a folder on Windows and Linux, the browser's IndexedDB in a page (Chapter 4).

### The features

Under the calls object is the core, and at its top sit the features, each a self-contained part of it: friends by username, groups, circles and their spaces, calls, notes, the wallet, plugins, the outside networks. Each feature speaks to the network through one narrow surface: send this envelope to that person, or to my own devices, and tell me what arrives. None of them chooses a route or seals anything itself.

### The network layer

Below the features is the core's network layer, which the next chapter covers in full. Its central part is the **switchboard**: it seals each outgoing envelope, picks a route for it, falls back to another when the first can't carry it, opens what arrives, tells copies apart and answers. Below it are the **routes** (the code calls them carriers): the relay's hub, Direct, the local network, SMS and LoRa, each of which knows how to move bytes and nothing else. The core decides; the app holds the sockets, the radio and the SMS code that do the moving.

### Storage

Under everything is storage: the core's database for conversations and settings, a secret store for keys, files for larger things, and, on Android, the phone's own databases. Chapter 4 is a tour of it.

## One app, started differently

Each platform starts the same app with a few switches set before the first screen is drawn:

1. **Is there a phone's channel behind the calls?** On Android, yes. Everywhere else, no.
2. **Is a phone linked?** A computer is a device of its own, exactly as an iPhone is. The start-up checks for a saved link to a phone, and where there is one it lays the phone's texts beside the computer's own conversations.
3. **Was the phone paired before 0.13.62?** Such a computer may have taken on the phone's identity. If so, it keeps it: it runs its own network under that identity and asks the phone only for texts.
4. **Is this a browser?** If so, there is no folder, no helper programs, nothing native, and storage is the browser's.

Then the network is set up, the routes start, and the screens draw.

> **Tip.** If you are trying to understand why a feature exists on one platform and not another, ask two questions: which answerer is in charge here, and which native piece does the feature need? Almost every difference falls out of those two.

## In short

- Uplink is one app on six platforms: Flutter draws it, and one Rust library, the core, holds its rules. Beside them are the network core, a C voice library, Go bridges, a browser extension, Uplink Admin and a Dart relay.
- The core, the network core and the voice library are inside the app; the bridges are helper processes beside it, fetched when a network is first switched on and checked against a fingerprint in the app; the relay is a separate server that never holds a key to a message.
- The core decides and the app carries out. The network core moves bytes and decides nothing (Chapter 5 has the core in full).
- Every screen asks one object, and which answerer stands behind it (Android, the device alone, the device with a linked phone's texts) is what makes the platforms differ.
- The network layer sits under the features, inside the core: they hand it envelopes; it seals, routes and opens them.

[^1]: The network core's own README lists what it never does: no address lookups, no DHT, no talking to servers the app did not name. The Direct route itself is covered in Part Three.
[^2]: Uplink and its Matrix helper use the MIT License. Most other chat helpers, including WhatsApp, use GNU AGPL v3.
[^3]: Uplink Admin is offered from a page of the documentation, with downloads for each system, and at satellite.im/app/admin. It doesn't update itself yet: a newer version is downloaded again.
[^4]: By default the extension holds its keys only in the browser's session storage, gone when the browser closes; "Stay signed in" keeps them on disk, sealed under a PIN the browser asks for once each time it starts. It never keeps your password.
[^5]: The public repositories are under github.com/UplinkMessenger (formerly Satellite-im). The first parts were split out on 2026-12-05; the offline routes, the plugin kit and the voice engine followed on 2026-12-10, and the plugin packs on 2026-12-11. The message cryptography, once a part in Dart, is in the core now. The others beside the app followed on 2026-12-24. The Discord voice bot, which once had a repository here too, was retired on 2026-12-10.
