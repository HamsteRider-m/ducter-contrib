import ObjectiveC.runtime
import UIKit
import WebKit

/// D758 (native feel, round 2): no form accessory bar above the keyboard.
///
/// WebKit puts a bar with ‹ › 完成 / Done above the keyboard whenever a field in the page is
/// focused: it is `WKContentView`'s `inputAccessoryView`. A messaging app has no such bar. The
/// property is read-only and its getter belongs to WebKit's private content view, so the only way
/// to take it away for the page's own fields is to give that one view an override: a subclass of
/// whatever class the content view has, made at runtime, whose `inputAccessoryView` answers nil,
/// and `object_setClass` on the instance.
///
/// App Store safety, said plainly: `WKContentView` is a private WebKit class, and subclassing it at
/// runtime is not documented API. The technique is small and known (the bar cannot be removed
/// through public API), it calls **no private selector**: only `object_setClass`, the runtime's
/// class functions, and the public `inputAccessoryView` getter. Nothing else in the web view is
/// touched. If WebKit renames the class, moves it out of the scroll view or refuses the subclass,
/// nothing happens: no override, no crash, the bar comes back. Reviewed again on each WebKit major.
enum KeyboardBar {
    /// The no-bar subclass made for one content view class, once per process (keyed by its base).
    private static var made: [ObjectIdentifier: AnyClass] = [:]

    /// Takes the bar away from the web view's content view, once; safe to call on every load.
    static func remove(from web: WKWebView) {
        guard let content = contentView(in: web), let cls = noBar(type(of: content)) else { return }
        if object_getClass(content) !== cls { object_setClass(content, cls) }
    }

    /// The page's content view: WebKit's WKContent* view in the scroll view, found by shape, never
    /// by asking a private class for its name (a renamed class simply isn't found: the bar stays).
    static func contentView(in web: WKWebView) -> UIView? {
        web.scrollView.subviews.first { String(describing: type(of: $0)).hasPrefix("WKContent") }
    }

    /// The same class with `inputAccessoryView` answering nil, made once per base class.
    static func noBar(_ base: AnyClass) -> AnyClass? {
        let id = ObjectIdentifier(base)
        if let c = made[id] { return c }
        let name = "DucterNoKeyboardBar_" + NSStringFromClass(base).replacingOccurrences(of: ".", with: "_")
        if let existing = NSClassFromString(name) {
            // A class of our name that is the right subclass: a second web view's call.
            guard class_getSuperclass(existing) == base else { return nil }
            made[id] = existing
            return existing
        }
        guard let c = objc_allocateClassPair(base, name, 0) else { return nil }
        let block: @convention(block) (AnyObject) -> UIView? = { _ in nil }
        guard class_addMethod(c, #selector(getter: UIResponder.inputAccessoryView), imp_implementationWithBlock(block), "@@:") else {
            objc_disposeClassPair(c)
            return nil
        }
        objc_registerClassPair(c)
        made[id] = c
        return c
    }
}