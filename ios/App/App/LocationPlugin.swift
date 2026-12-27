import Capacitor
import CoreLocation
import Foundation

// The iPhone's location for the page. WebKit's own navigator.geolocation asks a
// second time, in the name of the page's address ("localhost" in this app), after
// iOS has already asked for Plursky. The page puts its own navigator.geolocation
// on top of this plugin (native-location.jsx), so iOS asks once and by name.
// In front only: no background updates (set tracking has its own manager), and a
// fix is passed to the page and never kept.
@objc(LocationPlugin)
public class LocationPlugin: CAPPlugin, CAPBridgedPlugin, CLLocationManagerDelegate {
    public let identifier = "LocationPlugin"
    public let jsName = "PlurskyLocation"
    public let pluginMethods: [CAPPluginMethod] = [
        CAPPluginMethod(name: "start", returnType: CAPPluginReturnPromise),
        CAPPluginMethod(name: "stop", returnType: CAPPluginReturnPromise)
    ]

    private var manager: CLLocationManager?
    private var running = false

    // CLLocationManager calls back on the thread that made it.
    @objc func start(_ call: CAPPluginCall) {
        let precise = call.getBool("enableHighAccuracy") ?? false
        DispatchQueue.main.async {
            let m = self.manager ?? CLLocationManager()
            self.manager = m
            m.desiredAccuracy = precise ? kCLLocationAccuracyBest : kCLLocationAccuracyHundredMeters
            self.running = true
            m.delegate = self   // reports the current permission at once
            self.follow(m)
            call.resolve()
        }
    }

    @objc func stop(_ call: CAPPluginCall) {
        DispatchQueue.main.async {
            self.running = false
            self.manager?.stopUpdatingLocation()
            call.resolve()
        }
    }

    private func follow(_ m: CLLocationManager) {
        guard running else { return }
        switch m.authorizationStatus {
        case .notDetermined: m.requestWhenInUseAuthorization()
        case .authorizedWhenInUse, .authorizedAlways:
            // From the top each time: iOS sends a phone standing still nothing new,
            // and whoever just asked still needs a first fix.
            m.stopUpdatingLocation()
            m.startUpdatingLocation()
            notifyListeners("started", data: [:])   // a caller's timeout counts from here
        default: fail(1, "denied")
        }
    }

    private func fail(_ code: Int, _ message: String) {
        notifyListeners("error", data: ["code": code, "message": message])
    }

    public func locationManagerDidChangeAuthorization(_ manager: CLLocationManager) {
        follow(manager)
    }

    public func locationManager(_ manager: CLLocationManager, didUpdateLocations locations: [CLLocation]) {
        guard running, let l = locations.last, l.horizontalAccuracy >= 0 else { return }
        var fix: [String: Any] = [
            "latitude": l.coordinate.latitude, "longitude": l.coordinate.longitude,
            "accuracy": l.horizontalAccuracy, "timestamp": l.timestamp.timeIntervalSince1970 * 1000
        ]
        if l.verticalAccuracy > 0 { fix["altitude"] = l.altitude; fix["altitudeAccuracy"] = l.verticalAccuracy }
        if l.course >= 0 { fix["heading"] = l.course }
        if l.speed >= 0 { fix["speed"] = l.speed }
        notifyListeners("position", data: fix)
    }

    public func locationManager(_ manager: CLLocationManager, didFailWithError error: Error) {
        guard running else { return }
        // "Unknown" means no fix yet; iOS keeps trying.
        if (error as? CLError)?.code == .locationUnknown { return }
        if (error as? CLError)?.code == .denied { fail(1, "denied") } else { fail(2, "unavailable") }
    }
}
