# Off-grid power: 12 V battery and solar basics

Scope: the parts of a small 12-volt battery and solar system (battery, charge controller, panel, inverter), the order in which to connect and disconnect them, fuses and isolators, wire size, why you must never feed power into house wiring, and when you need a qualified electrician. It gives no instructions for mains (120 V or 230 V) wiring.

Public information compiled from the official sources cited below. It has not been reviewed by a doctor, electrician, engineer or any other licensed professional, and it may contain errors or be out of date. It is not medical, electrical, legal or professional advice. Verify it with a qualified professional and with your local authorities before relying on it. In an emergency, contact your local emergency services first. You use this information at your own risk.

Electricity and batteries can kill, burn or start fires. Do not work on mains wiring. If you are not sure, stop and ask a qualified electrician.

Sources: a US Forest Service field guide for setting up a basic solar system (2023), a stand-alone power system guideline prepared by the US Agency for International Development's Sri Lanka Energy Program and published by the Sri Lanka Sustainable Energy Authority, the US Energy Information Administration, the US Consumer Product Safety Commission. Electrical codes differ by country: where your country has its own wiring rules, they apply.

Battery safety, battery types and using a car battery are in "Off-grid power: battery safety and car batteries".

## 12 V system: the four main parts

- Solar panel (PV module): turns sunlight into direct current (DC). Most fixed panels face directly south in the northern hemisphere, or directly north in the southern hemisphere. [2] Any shading on a panel can drastically reduce or stop its output. [1]
- Battery: stores DC energy. For lead-acid batteries, the guideline says "deep cycle solar batteries" are the most suitable type for energy storage; starting (car) batteries are a different type. [3] If you use a lithium iron phosphate (LiFePO4) battery, use a controller that is made to charge it. [1]
- Charge controller: charges the battery from the panel without overcharging it; most modern controllers also protect the battery from over-discharge. It converts DC to DC. [3] It must match the battery's voltage and chemistry and have a current rating high enough for the panels connected to it. [1]
- Inverter: converts DC to alternating current (AC). Inverters connect to the battery and are made for one battery voltage (for example 12 V); check that the inverter's input voltage matches your battery and that its output suits the devices you will run. [1][3] It is not needed for devices that run on 12 V DC. [1]

![Small 12 V solar system: panel, charge controller, battery, DC loads and inverter, with the connection order numbered 1 to 3 and fuses near the battery](images/offgrid-12v-system.svg)

*Figure: parts of a small 12 V solar system, the connection order from the US Forest Service guide (1 battery to controller, 2 panel to controller, 3 inverter or loads) and where the main fuse goes. Diagram drawn for this pack (OpenCores) from the sources cited in this file; see images/CREDITS.md.*

## 12 V system: order of connecting the parts

The US Forest Service field guide for a basic system (one 12 V battery, a generic controller, one 100 W panel and a small inverter) gives this order: [1]

1. Check the battery: clean any corrosion from the terminals and check its voltage. The guide wants a reasonably charged battery: over 12.2 V for lead-acid, at least 13.4 V for LiFePO4.
2. Connect the charge controller to the battery FIRST: controller "−" lead to the battery "−" terminal, controller "+" lead to the battery "+" terminal. The guide says: "DO NOT connect to the solar panels until AFTER the batteries have been connected!"
3. Then connect the solar panel to the controller. With more than one panel, connect the panels one at a time.
4. Then connect the inverter to the battery (at the same point as the controller) and plug your devices into the inverter.
5. Check the battery voltage again: with good sun and a working controller it should rise slowly, and the controller should stop charging at the right point.

Observe polarity at every step: connect only + to + and − to −. [1] The guide uses clip leads for small currents and says ring terminals give better connections for heavy charging or a large inverter load. [1]

The Sri Lanka guideline adds, for any installation: follow the manufacturers' instructions, use insulated tools to avoid short circuits, label all switches and cables, and check the polarity of all connections before use. [3]

## 12 V system: order of disconnecting (shutting down)

The Sri Lanka guideline's shutdown procedure, written for a stand-alone system that also has an AC switchboard, is: [3]

1. Where possible, switch off all appliances, lights and refrigerators first.
2. Switch off the AC supply side (the main AC switch).
3. Isolate the solar panels (switch off the DC isolators on the panel side).
4. Switch off the inverter.
5. Switch off the battery isolator (battery circuit breakers) last.

To start up again, it says to follow the procedure in reverse. [3] This matches the US Forest Service order: the battery is connected first and disconnected last; the panels are never left connected to a controller that has no battery. [1][3]

Your charge controller's manual may give its own order. Where it does, follow it.

## 12 V system: fuses, circuit breakers and isolators

Land-based guidance (Sri Lanka guideline): [3]

1. DC systems produce high currents that can heat wires and batteries and cause a fire. Connect all loads through DC fuses.
2. Put an overcurrent device (fuse or breaker) on the positive output terminal of the battery, with the cable between the battery terminal and the device "as short as possible".
3. That device must be rated for DC, have a voltage rating of at least 1.25 times the nominal battery voltage, and an interrupting rating higher than the battery's short-circuit current.
4. A fuse or breaker's current rating must be less than the current rating of the cable it protects. Slow-blow fuses are commonly used in DC systems.
5. Fit a battery isolator (switch) that disconnects both the positive and negative cables, also rated for DC and for at least 1.25 times the battery voltage.
6. Put a fuse or circuit breaker between the solar panel and the controller (it is an item on the guideline's installation checklist).
7. Keep fuses, breakers and isolators, which can spark, outside the battery enclosure, in a ventilated place away from battery gases.

## 12 V system: wire size

- The land-based sources read for this pack give no wire-size table for small 12 V systems. The Sri Lanka guideline says only that the fuse must be rated below the cable's current rating and that installation must follow wiring rules. [3] Use your country's wiring rules or ask a qualified electrician.
- Site the batteries near the solar panels, but not where they shade the panels. [1] Long, thin DC cables lose voltage: the US Forest Service guide shows the output voltage of a large inverter sagging "due to the high current voltage drop in the DC cables going to the inverter". [1]
- No fuse or cable-size table from a land-based official source was found, so none is given. A boat-wiring table used in earlier versions of this pack was removed in round 3.

## Never feed power into the house wiring

- Never power house wiring by plugging a generator into a wall outlet ("backfeeding"). The US Consumer Product Safety Commission says this is extremely dangerous, puts utility workers and neighbours on the same transformer at risk of electrocution, and bypasses household circuit protection. [4]
- This pack applies the same rule to inverters and battery power stations: connect devices directly to them, never to a wall socket. That sentence is editorial; the cited agency speaks of generators.

## When you need a qualified electrician

- Any connection to a building's fixed wiring. [3][4]
- The Sri Lanka guideline says the installation of a battery system "shall be done by qualified professionals", that installation must follow the wiring rules and safety regulations, and that circuits are to be inspected and tested (it names the British wiring standard BS 7671). [3]
- Choosing wire sizes and fuse ratings for anything beyond a small plug-in kit. [3]

## Sources

1. Field Guide – Setting Up a Basic Solar System (Summer 2023), National Greening Fire Team — USDA Forest Service (United States). https://www.fs.usda.gov/sites/default/files/2023-10/GFT-Setting-Up-a-Solar-System.pdf (retrieved 2026-11-15; fs.usda.gov refuses automated requests, so the text was read from the Internet Archive's copy of this official PDF, snapshot of 8 February 2025: https://web.archive.org/web/20250208230645/https://www.fs.usda.gov/sites/default/files/2023-10/GFT-Setting-Up-a-Solar-System.pdf). The guide credits its author, a Washington State Department of Natural Resources employee; cited for facts with attribution.
2. Photovoltaics and electricity — US Energy Information Administration (EIA). https://www.eia.gov/energyexplained/solar/photovoltaics-and-electricity.php (retrieved 2026-11-15)
3. Guidelines on Design, Installation, Operation and Maintenance of Stand-Alone Power Systems and Power Backup Systems, Version 1 — prepared by the US Agency for International Development (USAID) Sri Lanka Energy Program; published by the Sri Lanka Sustainable Energy Authority. https://www.energy.gov.lk/images/guidelines-on-design-installation-operation-and-maintenance-of-standalone-power-systems-and-power-backup-systems.pdf (retrieved 2026-11-15). No reuse licence is stated; cited for facts only.
4. Portable Generator Hazards, CPSC Safety Alert (October 2021) — US Consumer Product Safety Commission. https://www.cpsc.gov/s3fs-public/5123_SafetyAlert_PortableGenerators_102021.pdf (retrieved 2026-11-15)

Further reading (not used for the text above): Photovoltaic Systems: A Buyer's Guide (Natural Resources Canada, 2002), https://natural-resources.canada.ca/sites/www.nrcan.gc.ca/files/canmetenergy/files/pubs/PhotovoltaicSystemsBuyerGuide.pdf ; Power outages: get prepared (Government of Canada), https://www.canada.ca/en/services/policing/emergencies/preparedness/get-prepared/hazards-emergencies/power-outages/how-prepare.html
