#!/usr/bin/env python3
"""Plays Plursky's practice walk to a real iPhone from a Mac, so nobody has to walk.

The phone sits locked on a desk while its system location follows the walk that
PRACTICE_SETS in chrome.jsx expects. Nothing attaches to Plursky: a debugger
would stop iOS from suspending the app, and the locked-phone result would mean
nothing. Never start Plursky from Xcode for this; open it from the Home Screen.

    python3 -m venv /tmp/desk-walk && /tmp/desk-walk/bin/pip install pymobiledevice3==11.84.0
    /tmp/desk-walk/bin/python scripts/field/desk-walk.py     # rm -r /tmp/desk-walk after
    python3 scripts/field/desk-walk.py --simulator <udid>    # same walk, simulator
    python3 scripts/field/desk-walk.py --print               # the route, no phone
    ... desk-walk.py --place-minutes 3    # moves A, B, C by the clock, no Return needed

Needs a cable, a phone that trusts this Mac, and Developer Mode on. While it
runs, every app on the phone sees the pretend location, Find My included. The
real one is put back when this ends or is stopped with Ctrl+C. If the cable
drops, this keeps trying to reach the phone again: up to 30 minutes before the
walk, 3 minutes during it. If it gives up or crashes, plug in and run this with
--clear, or restart the phone.
"""
import argparse
import asyncio
import contextlib
import math
import random
import subprocess
import sys
import threading
from datetime import datetime, timedelta

# Open desert beside a race track, so no one's home or venue is in the repo.
PLACES = {
    "A": (36.27220, -115.01060),
    "B": (36.27337, -115.01060),
    "C": (36.27220, -115.00915),
    "away": (36.26900, -115.01060),
}
# (minutes after the first set starts, where), walked in a straight line between.
WALK = [
    (0, "A"), (31, "A"), (34, "B"), (50, "B"), (56, "away"), (72, "away"),
    (77, "C"), (78, "C"), (83, "away"), (101, "away"), (105, "A"), (127, "A"),
]
END_MIN = WALK[-1][0]
SEND_EVERY_S = 2       # a phone standing still still reports fresh fixes
JITTER_M = 3
LOST_AFTER_S = 60
CONNECT_S = 45         # one try at reaching the phone
RETRY_S = 5
# The walk can lose this much: a visit still has its other minutes to count.
MAX_LOST_WALK_S = 180
MAX_LOST_BEFORE_S = 30 * 60


def position(minute):
    """Where the walker is at a minute, before jitter."""
    if minute <= WALK[0][0]:
        return PLACES[WALK[0][1]]
    for (m0, p0), (m1, p1) in zip(WALK, WALK[1:]):
        if minute <= m1:
            f = (minute - m0) / (m1 - m0)
            a, b = PLACES[p0], PLACES[p1]
            return a[0] + (b[0] - a[0]) * f, a[1] + (b[1] - a[1]) * f
    return PLACES[WALK[-1][1]]


def jitter(at):
    lat, lng = at
    return (
        lat + random.gauss(0, JITTER_M) / 111_320,
        lng + random.gauss(0, JITTER_M) / (111_320 * math.cos(math.radians(lat))),
    )


class Simulator:
    def __init__(self, udid):
        self.udid = udid

    async def _location(self, *args):
        # No stdin: the prompts own it. Not subprocess.run: a stuck simctl would stop the whole script.
        p = await asyncio.create_subprocess_exec(
            "xcrun", "simctl", "location", self.udid, *args, stdin=asyncio.subprocess.DEVNULL)
        try:
            code = await asyncio.wait_for(p.wait(), 30)
        finally:
            # Stopped halfway: a late "set" must not land after the final "clear".
            if p.returncode is None:
                p.kill()
                await p.wait()
        if code:
            raise RuntimeError(f"simctl location ended with {code}")

    async def set(self, lat, lng):
        await self._location("set", f"{lat:.6f},{lng:.6f}")

    async def clear(self):
        await self._location("clear")


class NoPhone(Exception):
    pass


@contextlib.asynccontextmanager
async def phone():
    from pymobiledevice3.remote.rsd_tunnel import PreferredRsdTunnel
    from pymobiledevice3.services.dvt.instruments.dvt_provider import DvtProvider
    from pymobiledevice3.services.dvt.instruments.location_simulation import LocationSimulation

    async with contextlib.AsyncExitStack() as stack:
        try:
            rsd = await stack.enter_async_context(PreferredRsdTunnel(serial=None))
            dvt = await stack.enter_async_context(DvtProvider(rsd))
            loc = await stack.enter_async_context(LocationSimulation(dvt))
        except Exception as e:
            raise NoPhone(f"Couldn't reach the phone ({type(e).__name__}). Plug it in, unlock it, tap Trust, and turn on "
                          "Developer Mode in Settings, Privacy & Security.\nIf Developer Mode isn't listed there, run "
                          "`pymobiledevice3 amfi reveal-developer-mode` with the phone plugged in.") from e
        print(f"Connected to an iPhone on iOS {rsd.product_version}.")
        yield loc


@contextlib.asynccontextmanager
async def simulator(udid):
    yield Simulator(udid)


async def ask(text):
    """input() on a daemon thread, so losing the phone can end the script while it waits."""
    loop = asyncio.get_running_loop()
    answer = loop.create_future()

    def finish(line, error):
        if answer.done():
            return
        if error:
            answer.set_exception(error)
        else:
            answer.set_result(line.strip())

    def read():
        line, error = "", None
        try:
            line = input(text)
        except EOFError:
            error = RuntimeError("no keyboard to read from")
        with contextlib.suppress(RuntimeError):    # the loop has already closed
            loop.call_soon_threadsafe(finish, line, error)

    threading.Thread(target=read, daemon=True).start()
    return await answer


def first_set_at(text, now):
    t = datetime.strptime(text, "%H:%M")
    at = now.replace(hour=t.hour, minute=t.minute, second=0, microsecond=0)
    if at < now - timedelta(minutes=1):
        at += timedelta(days=1)
    return at


class Walker:
    """Keeps sending the current place; `where` is swapped as the walk goes on."""

    def __init__(self, connect):
        self.connect = connect
        self.where = lambda: PLACES["A"]
        self.on_walk = False
        self.sent = 0
        self.worst_gap = 0.0
        self.last = None
        self.cleared = False

    async def _session(self):
        """One connection, opened and closed by the same task."""
        loop = asyncio.get_running_loop()
        async with self.connect() as target:
            self.cleared, ok = False, True
            try:
                while True:
                    ok = False
                    await asyncio.wait_for(target.set(*jitter(self.where())), LOST_AFTER_S)
                    ok = True
                    now = loop.time()
                    if self.last is not None:
                        self.worst_gap = max(self.worst_gap, now - self.last)
                    self.last = now
                    self.sent += 1
                    await asyncio.sleep(SEND_EVERY_S)
            except asyncio.CancelledError:
                ok = True      # stopped by us, not by the phone
                raise
            finally:
                if ok:
                    with contextlib.suppress(Exception):
                        await asyncio.wait_for(target.clear(), 10)
                        self.cleared = True

    async def run(self):
        """Sends until cancelled. Returns why, once the phone has been gone too long."""
        loop = asyncio.get_running_loop()
        lost_at = None

        def too_long():
            return lost_at is not None and loop.time() - lost_at > (MAX_LOST_WALK_S if self.on_walk else MAX_LOST_BEFORE_S)

        while True:
            before = self.sent
            task, tried = asyncio.create_task(self._session()), loop.time()
            try:
                while not task.done():
                    await asyncio.wait({task}, timeout=1)
                    # Checked before a comeback is accepted: a phone back too late is still too late.
                    if too_long():
                        break
                    if self.sent > before and lost_at is not None:
                        print(f"  {datetime.now():%H:%M:%S}  Reached the phone again after {loop.time() - lost_at:.0f} s.", flush=True)
                        lost_at = None
                    if self.sent == before and loop.time() - tried > CONNECT_S:
                        break
            finally:
                task.cancel()
                await asyncio.wait({task}, timeout=20)
            error = task.exception() if task.done() and not task.cancelled() else None
            if self.sent == 0:
                return str(error) if isinstance(error, NoPhone) else f"Couldn't reach the phone ({type(error).__name__ if error else 'no answer'})."
            if lost_at is None:
                lost_at = self.last
                print(f"\n  {datetime.now():%H:%M:%S}  Lost the phone ({type(error).__name__ if error else 'no answer'}). "
                      "Check the cable; trying again.", flush=True)
            if too_long():
                return ("The phone was gone too long" + (", so this walk doesn't count" if self.on_walk else "") +
                        ". Check the cable, run this with --clear, and start again.")
            await asyncio.sleep(RETRY_S)


async def steps(walker, place_minutes=None):
    print("On the phone, open the practice walk (plursky.com/tester/ has the button).")
    for name in ("A", "B", "C"):
        walker.where = lambda name=name: PLACES[name]
        if place_minutes:
            until = datetime.now() + timedelta(minutes=place_minutes)
            print(f"  Stage {name} until {until:%H:%M:%S}: tap \"I'm here\" next to it.", flush=True)
            await asyncio.sleep(place_minutes * 60)
            continue
        await ask(f"Wait 5 seconds, tap \"I'm here\" for Stage {name}. When it says Placed, press Return. ")
    walker.where = lambda: PLACES["A"]
    while True:
        text = await ask("Tap Start. Type when the first set starts, in 24-hour time (like 21:45): ")
        try:
            start = first_set_at(text, datetime.now())
        except ValueError:
            print("That isn't a time like 21:45.")
            continue
        wait = start - datetime.now()
        # A walk that would cross 08:00 waits for it (practiceWalkStart in chrome.jsx).
        if wait < timedelta(minutes=7) or (start.hour, start.minute) == (8, 0) and wait < timedelta(minutes=END_MIN):
            break
        print("The first set starts about 5 minutes after Start, or at 08:00 for an early-morning walk. "
              "Check the time on the phone.")
    walker.worst_gap = 0.0
    walker.on_walk = True
    walker.where = lambda: position((datetime.now() - start).total_seconds() / 60)
    end = start + timedelta(minutes=END_MIN)
    print(f"Lock the phone and leave it until {end:%H:%M}. Keep the cable in and this window open.")
    while (left := (end - datetime.now()).total_seconds()) > 0:
        await asyncio.sleep(min(left, 600))
        print(f"  {datetime.now():%H:%M}  {walker.sent} places sent, longest gap {walker.worst_gap:.0f} s", flush=True)
    await ask("Done. Unlock, open Plursky, tap Copy results, then press Return to give the phone its real location back. ")


async def walk(walker, place_minutes=None):
    sending = asyncio.create_task(walker.run())
    walking = asyncio.create_task(steps(walker, place_minutes))
    try:
        await asyncio.wait({sending, walking}, return_when=asyncio.FIRST_COMPLETED)
        if sending.done():
            print(f"\n{sending.result()}")
            return 1
        walking.result()
        return 0
    finally:
        walking.cancel()
        sending.cancel()
        await asyncio.wait({sending})
        if walker.sent:
            print("The phone is back on its real location." if walker.cleared else
                  "Couldn't put the real location back. Plug in and run this with --clear, or restart the phone.")


async def main():
    ap = argparse.ArgumentParser(description=__doc__, formatter_class=argparse.RawDescriptionHelpFormatter)
    ap.add_argument("--simulator", metavar="UDID")
    ap.add_argument("--print", action="store_true", dest="show")
    ap.add_argument("--place-minutes", type=float, metavar="N", help="stay N minutes at each stage instead of waiting for Return")
    ap.add_argument("--clear", action="store_true", help="give the phone its real location back, and stop")
    args = ap.parse_args()
    if args.show:
        for minute, place in WALK:
            print(f"{minute:>4} min  {place:<5} {PLACES[place][0]:.5f}, {PLACES[place][1]:.5f}")
        return 0

    awake = subprocess.Popen(["caffeinate", "-i"]) if sys.platform == "darwin" else None
    try:
        connect = (lambda: simulator(args.simulator)) if args.simulator else phone
        if args.clear:
            try:
                async with connect() as target:
                    await target.clear()
            except NoPhone as e:
                print(e)
                return 1
            print("The phone is back on its real location.")
            return 0
        return await walk(Walker(connect), args.place_minutes)
    finally:
        if awake:
            awake.terminate()


if __name__ == "__main__":
    sys.exit(asyncio.run(main()))
