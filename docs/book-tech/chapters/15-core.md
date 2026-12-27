# 5. The new core

Until now, almost everything Uplink knows and decides has been written in the same language as its screens. This chapter is about the largest change to that since the app began: one library in Rust, **the core**, that holds the rules, with the screens left to draw. It is written and in the open, and it is being tested; it has not reached anybody's device yet.

> **Not yet.** Uplink 0.16.6, the version this book describes, does not have the new core. It arrives with a later release, once testing is done. Everywhere else in this book, "the app" means the app people have today, and a card says where the core will change something.

## The shape of it

```
   TODAY (0.16.6)                       WITH THE CORE
 +--------------------------+         +--------------------------+
 | Dart                     |         | Dart / Flutter           |
 |  screens and animation   |         |  screens and animation   |
 |  messages, circles,      |         |  sockets, files, camera  |
 |  spaces, network rules,  |         +------------+-------------+
 |  sealing, storage        |                      | six C functions
 +--+--------+--------+-----+         +------------v-------------+
    |        |        |               | The core (Rust)          |
 +--v---+ +--v---+ +--v----+          |  messages . circles .    |
 | net- | | com- | | voice |          |  spaces . network rules .|
 | work | | pute | | (C)   |          |  sealing . its database  |
 | core | | Rust | |       |          +--------------------------+
 | Rust | |      | |       |           beside it, as before: the
 +------+ +------+ +-------+           network core and voice (C)
```

Two things in this book are called a core, so it helps to keep them apart. The **network core** is the older one: Direct links, Tor and the VPN's tunnel. It carries bytes and decides nothing. **The core**, without another word, is the new one, and deciding is its whole job. The two stay separate libraries.

## Why move it

- **One copy of each rule.** The same rule used to be written two to four times: in Dart, in Rust where Dart was too slow, in Kotlin for what an Android phone does with the app closed, and again for the browser, whose numbers work differently. Each copy had to be tested against the others. With the core there is one, on every platform.
- **Other faces.** Nothing in the core knows that Flutter is there. A command line, a native Mac app or a widget could sit on the same rules.
- **Work off the screen's thread.** The core answers away from the thread that draws, so a busy conversation has less chance to hold up a scroll.
- **Rules that can be replayed.** The way the core runs, described below, lets a test play days of messages between several devices in a moment, and get the same result every time.

> **Why it's built this way.** The app was first built the other way round on purpose: every rule in Dart, and native code as small as possible. That was right for a young app, where one language meant one place to change. As the app grew, the same reasoning (write each rule once) came to point at a library every platform can share. What it costs is a build that needs Rust for every system, and no second implementation to fall back on.

## What moved, and what stayed

| In the core | Still in the app |
|---|---|
| Conversations: order, unread counts, edits, what was read, what waits to be sent | Drawing them, and every animation |
| Sealing and opening, keys, signatures, ML-KEM-768 | The platform's secret store, and signing with keys it holds |
| The switchboard: which route, when to try again, what is a copy | The sockets themselves, and the SMS and local network code |
| Friends, groups, circles, spaces and who may do what | Files, the camera, the microphone, notifications |
| What an account's devices keep the same | Asking for permissions |
| Automod, search, the lock's rules, the vault, plugin packs | The wallet's and the lock's prompts |

The network core and the voice library stay as they were, and so do the relay, the bridges and the browser extension. The SDK has a Rust library of its own, for spaces; it is a different one, and Part Five covers it.

## One door

The app reaches the core through six C functions, and no more will be needed. They carry bytes: the app asks for room, writes its request there and hands it over; it reads the answer where it lies and gives the room back, which is wiped, since it may have held a key or somebody's words.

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

Today a computer or an iPhone keeps friends' conversations and much else in one JSON document, written whole (Chapter 4). The core keeps them in a **SQLite database**: one file, in which each part has tables of its own, and a message is a row. What a turn changes, in however many tables, is kept together or not at all, so a computer that loses power never comes back with a message counted but missing.

A damaged database is put aside, never written over, and the core starts another. What an older version left is read in the first time the new one starts, and the core goes on writing the older form beside its own for a while, so that going back to the version before still finds the conversations.

On Android, texts stay where they are, in the phone's own SMS database.

## In a browser

The same core runs in a page, compiled to **WebAssembly**, with a second copy of it in a worker for calls that take their time. A page has no files, so the core hands the app its rows in blocks, and they go into the browser's database, sealed as everything there is.

It changes one thing about the page: its content policy has to allow WebAssembly to run.

> **Tip.** The cryptography is where a browser changes most. The page runs the same ML-KEM and the same AES-GCM code as every other platform, in place of versions written around the way a browser counts.

## Android with the app closed

A phone gets messages while no screen exists. Android starts a small Kotlin part of the app then, and starting Flutter for one notification would be slow and heavy. So Kotlin used to know some of the rules itself: which text is a sign-in code, what a notification may say. With the core, Kotlin asks the same library through the same door, and gets the same answer the open app would.

## How it is checked

- **Recordings of the app before it.** For each part that moved, what the older code answered was written down first, as files of examples. The core is held to them.
- **Talking to the release.** Test devices with the new app are set beside devices running 0.16.6 itself, on a relay of their own, and made to exchange messages, circles, spaces and calls both ways.
- **Updating from the release.** Folders written by 0.16.6 are opened with the new app, to see that everything is still there.
- **Its own tests**: a little over 3,200, among about 310,000 lines of Rust, tests included.[^1]

> **Not yet.** Automatic tests are not people using it. The new app still has to be used by hand on each platform before it goes out, and the iPhone's turn comes last.

## Reading it, or building on it

The core is a public repository of its own, MIT like the app, and Uplink includes it at a pinned commit. Its documentation says how to put another interface on top: keep a small conversation with yourself first, then connect the platform's services one at a time.[^2] It also has a command for plugin authors, which checks a plugin file with exactly the rules the app will use.

> **Architecture.** The core is not a service and has no server. It is a library inside the app, on the person's device, and it holds keys only as long as the app's process does. Nothing about what Uplink's relays can see changes with it.

## In short

- The core is one Rust library that will hold Uplink's rules on every platform, leaving Flutter to draw. It is written and public, is being tested, and is not in 0.16.6.
- It is a different library from the network core, which goes on carrying Direct, Tor and the VPN.
- The app reaches it through six C functions; the Dart side of every call is generated, and mismatched builds refuse to talk.
- It runs in turns, with no thread, clock, disk or network of its own, so the same events always end the same way.
- Conversations move from one JSON document into a SQLite database, where a turn's changes are kept together or not at all.
- A browser runs the same core as WebAssembly, and Android asks it with the app closed.

[^1]: Counted on 27 December 2026.
[^2]: At github.com/UplinkMessenger/core. Its documentation has a guide to building another interface, a list of what each platform must provide, and a map of where each feature starts.
