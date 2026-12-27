# 5. The core

Everything Uplink knows and decides is in one library, written in Rust: **the core**. The screens draw what it says and tell it what was tapped. This chapter opens it: what is inside, how the app talks to it, how it runs, and how it can be the same thing on a phone, a computer and a web page.

> **Note.** The core reaches people with the release after 0.16.6. An older copy of the app keeps to the same rules, and talks to a new one as before, but has most of them written in Dart.

## The shape of it

```
 +-------------------------------------------------------+
 |  Dart / Flutter                                       |
 |    screens and animation                              |
 |    sockets . files . camera . microphone . prompts    |
 +---------------------------+---------------------------+
                             |  six C functions
 +---------------------------v---------------------------+
 |  The core (Rust)                                      |
 |    messages . friends . circles . spaces .            |
 |    network rules . sealing . search . its database    |
 +-------------------------------------------------------+
    beside it, deciding nothing:
 +-----------------------+   +-----------------------+
 | The network core      |   | The voice library     |
 | (Rust) Direct,Tor,VPN |   | (C) noise, gain, FX   |
 +-----------------------+   +-----------------------+
```

Two things in this book are called a core, so it helps to keep them apart. The **network core** carries bytes for Direct links, Tor and the VPN's tunnel, and decides nothing. **The core**, without another word, is the one this chapter is about, and deciding is its whole job. They are separate libraries.

## Why one core

- **One copy of each rule.** Before the core, the same rule was written two to four times: in Dart, in Rust where Dart was too slow, in Kotlin for what an Android phone does with the app closed, and again for the browser, whose numbers work differently. Each copy had to be tested against the others. Now there is one, on every platform.
- **Other faces.** Nothing in the core knows that Flutter is there. A command line, a native Mac app or a widget could sit on the same rules.
- **Work off the screen's thread.** The core answers away from the thread that draws, so a busy conversation has less chance to hold up a scroll.
- **Rules that can be replayed.** The way the core runs, described below, lets a test play days of messages between several devices in a moment, and get the same result every time.

> **Why it's built this way.** The app was first built the other way round on purpose: every rule in Dart, and native code as small as possible. That was right for a young app, where one language meant one place to change. As the app grew, the same reasoning (write each rule once) came to point at a library every platform can share. So the rules moved, a part at a time, each held to what the Dart before it had answered. What it costs is a build that needs Rust for every system, and no second implementation to fall back on.

## Who does what

| The core | The app around it |
|---|---|
| Conversations: order, unread counts, edits, what was read, what waits to be sent | Drawing them, and every animation |
| Sealing and opening, keys, signatures, ML-KEM-768 | The platform's secret store, and signing with keys it holds |
| The switchboard: which route, when to try again, what is a copy | The sockets themselves, and the SMS and local network code |
| Friends, groups, circles, spaces and who may do what | Notifications, as the core words them |
| Calls: who is in one, who is connected to whom, what rings | The microphone, the camera and WebRTC |
| Files: the lists, the order of transfers, each step of a folder's sync | Reading and writing the disk, and the requests to the relay |
| What an account's devices keep the same | Asking for permissions |
| Other networks' chats, and how each helper program is spoken with | Starting the helpers, and the sign-in windows |
| Search, the automod, plugin rules, the lock, the vault, the wallet's payments | The prompts for a PIN, a fingerprint or a payment |
| What a language model is asked, and what is made of the answer | Running the model, or calling the service |

> **Key idea.** The app around the core is a **host**. It has hands and no opinions: it opens this socket, writes this file, shows this notice, because the core asked, and reports what came of it.

The relay, the bridges and the browser extension are programs of their own and are not part of the core. The SDK has a Rust library too, for spaces; it is a different one, and Part Five covers it.

## One door

The app reaches the core through six C functions, and no more are needed however many calls there are. They carry bytes: the app asks for room, writes its request there and hands it over; it reads the answer where it lies and gives the room back, which is wiped, since it may have held a key or somebody's words.

Which call is meant is inside the bytes. Every call is a Rust function written once, in a table, and the Dart side of each is generated from it, with its types. Both sides carry a number made from every name and type in that table, and compare it before the first call. So an app and a core from different builds stop at once, and never misread each other.

There are two kinds of call:

- **At once**: short, keeps nothing, answered on the thread that asked. Checking a signature is one.
- **Aside**: goes to a thread of the core's own and answers when it is done. Sealing a large file is one.

A call can fail in two ways, and the difference matters to whoever wrote the screen. A **refusal** is the world outside: a full disk, a file that is gone. A **fault** is a mistake in the code. A fault ends that one call and not the app, and says where in the source it happened, never what was being worked on.

## A core that runs

Most of the core is not single calls but something that remembers: conversations, friends, circles, connections. That part is one object, and it is built strangely on purpose. It has **no thread, no clock, no disk and no network of its own**.

```
  a tap . a packet arrives . a timer . an answer
                     |
                     v   one at a time, with the time given
             +---------------+
             |    a turn     |   an ordinary function,
             |  of the core  |   touching nothing outside
             +-------+-------+
                     |  hands over
     +---------------+----------------+---------------+
     v               v                v               v
  what to keep   what the screens  questions       when to be
  (all or none)  now see (only     for the app     woken next
                 what changed)     ("send this")
```

Everything that happens is a **turn**: a tap, a packet, an answer it was waiting for, the time it asked to be woken at. Turns run one after another. Each is told what time it is, changes what the core knows, and ends by handing over four things: what is to be kept, what the screens now see, what the app is asked to do, and when to wake the core next.

A screen doesn't ask again and again. It **watches** one thing, such as a conversation or the rail, and is sent it again only when it has come out different. A long list is a **feed**: everything once, and from then on only the rows that changed.

> **Key idea.** The same turns in the same order always end the same way. A fault that took three devices and a lost connection to bring about can be written down as a list of turns and played again until it is understood.

If a turn fails, the core is thrown away with whatever that turn had half changed, and opened again from what was kept. Everything is there but that one turn.

## A database of its own

The core keeps conversations, what spaces keep, other networks' chats, search and settings in a **SQLite database**: one file, in which each part has tables of its own, and a message is a row. It took the place of one JSON document that was written whole (Chapter 4). What a turn changes, in however many tables, is kept together or not at all, so a computer that loses power never comes back with a message counted but missing.

A damaged database is put aside, never written over, and the core starts another. What an older version left is read in the first time the core starts, and it goes on writing the older form beside its own for a while, so that going back to the version before still finds the conversations.

On Android, texts stay where they are, in the phone's own SMS database.

## In a browser

The same core runs in a page, compiled to **WebAssembly**, with a second copy of it in a worker for calls that take their time. A page has no files, so the core hands the app its rows in blocks, and they go into the browser's database, sealed as everything there is.

It asks one thing of the page: its content policy has to allow WebAssembly to run.

> **Tip.** The cryptography is where a browser changes most. The page runs the same ML-KEM and the same AES-GCM code as every other platform, in place of versions written around the way a browser counts.

## Android with the app closed

A phone gets messages while no screen exists. Android starts a small Kotlin part of the app then, and starting Flutter for one notification would be slow and heavy. So Kotlin asks the core through the same door: which text is a sign-in code, what a notification may say. It gets the same answer the open app would. Before the core, Kotlin had to know those rules itself.

## How it is checked

- **Recordings of the app before it.** For each part, what the older Dart answered was written down first, as files of examples. The core is held to them.
- **Talking to the version before.** Test devices with the core are set beside devices running 0.16.6 itself, on a relay of their own, and made to exchange messages, circles, spaces and calls both ways.
- **Updating from the version before.** Folders written by 0.16.6 are opened with the core, to see that everything is still there.
- **Its own tests**: a little over 3,200, among about 310,000 lines of Rust, tests included.[^1]

## What it changed

| On one Mac, busy with other work | Before | With the core |
|---|---|---|
| Signing something | 2.5 ms | 0.03 ms |
| One more message in a chat of 100,000, all of it loaded | 552 to 1,022 ms | 8 to 27 ms |
| 200 messages arriving in a space of 5,000 | 328 ms | 33 to 70 ms |
| Sending a message, the part that holds up drawing | 1.2 to 1.5 ms | 0.4 to 0.5 ms |
| 400 messages sent at once, each from start to finish | 1.1 to 1.2 ms | 1.8 to 1.9 ms |
| The library's size in the Mac app | 2.1 MB | 10.3 MB |
| What a visitor of the web app downloads for it, compressed | nothing | 1.8 MB |

The last three are worse, and are here for that reason.[^2] For most people the speed was never the point: the chats that gain are the very long ones. What everybody gains is that a rule mended once is mended everywhere.

## Reading it, or building on it

The core is a public repository of its own, MIT like the app, and Uplink includes it at a pinned commit. Its documentation says how to put another interface on top: keep a small conversation with yourself first, then connect the platform's services one at a time.[^3] It also has a command for plugin authors, which checks a plugin file with exactly the rules the app will use.

> **Architecture.** The core is not a service and has no server. It is a library inside the app, on the person's device, and it holds keys only as long as the app's process does. Nothing about what Uplink's relays can see changes with it.

## In short

- The core is one Rust library that holds Uplink's rules on every platform. Flutter draws, and the app around the core carries out what it asks for.
- It is a different library from the network core, which carries Direct, Tor and the VPN and decides nothing.
- The app reaches it through six C functions; the Dart side of every call is generated, and mismatched builds refuse to talk.
- It runs in turns, with no thread, clock, disk or network of its own, so the same events always end the same way.
- Conversations are in a SQLite database, where a turn's changes are kept together or not at all.
- A browser runs the same core as WebAssembly, and Android asks it with the app closed.

[^1]: Counted on 27 December 2026.
[^2]: The core was built for release and the Dart as tests run it, so the app itself gains less than the first rows say. A phone and a browser had not been timed when this was written.
[^3]: At github.com/UplinkMessenger/core. Its documentation has a guide to building another interface, a list of what each platform must provide, and a map of where each feature starts.
