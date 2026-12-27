# Part One: The shape of Uplink

Before sealing, relays or the chain, it helps to see the whole machine at once. Uplink is one app, written once and run on Android, iPhone, Mac, Windows, Linux and in a browser, drawing its screens over one core in Rust, with a handful of smaller programs around it: a second Rust library for the network, a voice library in C, bridges to other chat networks, a browser extension, an app for looking after circles, and the relay that most traffic passes through.

This part is the map. The first chapter names the programs and shows how the app itself is layered, including the one idea that explains most platform differences: the screens never know who answers them. The second follows the network layer, the switchboard, its routes, and the envelopes and packets they carry. The third is about who is who: the account, the identity key, the device, and why "one identity" and "one device" are not the same thing. The fourth says what each device keeps, where, and what never leaves it, and what each platform can and cannot do. The last opens the core itself: one Rust library that holds the app's rules and leaves the screens to draw.

Keep this part in mind as you read the rest. Each later part zooms into one box on this map.
