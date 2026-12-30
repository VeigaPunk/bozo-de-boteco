import XCTest

// Bozó de Boteco iOS: UI tests with screenshots, in name order.
//
// Environment (xcodebuild passes TEST_RUNNER_<NAME> to the runner as <NAME>; simulator processes can write host paths):
//   BZ_SHOTS_DIR  host directory for PNG copies of every screenshot.
//   BZ_E2E_DIR    directory shared with ios/ci/guest.mjs, a Chromium player that joins the app's lobby. Unset: that
//                 part is skipped.

private let codePattern = "[ABCDEFGHJKMNPQRSTUVWXYZ23456789]{6}"

private struct UITestFailure: LocalizedError, CustomStringConvertible {
    let description: String
    var errorDescription: String? { description }
}

final class BozoDeBotecoUITests: XCTestCase {
    private var failShots = 0

    override func setUpWithError() throws {
        continueAfterFailure = false
    }

    // MARK: - Tests

    /// The launch splash, the title in English, and in Portuguese after the game's own language button.
    @MainActor
    func test1TitleAndLanguage() throws {
        let app = launch(reset: true, extraArguments: ["-BZHoldSplash"])
        let splash = app.descendants(matching: .any)["splash"]
        if poll(10, until: { splash.exists }) { shot("00-splash") }
        try waitForButton(app, "Play against the house", timeout: 60)
        try require("the launch splash to fade out", 15) { !splash.exists }
        settle(1.5)
        shot("01-title-en")
        try waitForButton(app, "Português", timeout: 10).tap()
        try waitForButton(app, "Jogar contra a casa", timeout: 30)
        settle(1.5)
        shot("01-title-pt")
        try waitForButton(app, "English", timeout: 10).tap()
        try waitForButton(app, "Play against the house", timeout: 30)
    }

    /// A round against the house by touch: shake, lift the cup, throw again, mark a box, the house's turn; then the table
    /// is left and resumed after the app was closed for good.
    @MainActor
    func test2PlayLeaveAndResume() throws {
        var app = launch(reset: true)
        let play = try waitForButton(app, "Play against the house", timeout: 60)
        // The splash lies over the title for a moment more and takes the taps meant for it.
        try require("the launch splash to fade out", 15) { !app.descendants(matching: .any)["splash"].exists }
        play.tap()
        let start = try waitForButton(app, "Start", timeout: 20)
        settle(1)
        shot("02-setup")
        start.tap()
        try waitForButton(app, "Shake", timeout: 30).tap()
        try waitForButton(app, "Lift the cup", timeout: 20).tap()
        let again = button(app, containing: "Throw again")
        try require("a second throw", 20) { again.exists && again.isEnabled }
        settle(1)
        shot("03-first-throw")
        // A box reads "General: 0" once the dice are up, "General" before.
        let general = app.descendants(matching: .any).matching(NSPredicate(format: "label BEGINSWITH %@", "General: ")).firstMatch
        try require("the General box to be open", 10) { general.exists && general.isHittable }
        general.tap()
        let mark = app.buttons.matching(NSPredicate(format: "label ENDSWITH %@ AND (label BEGINSWITH %@ OR label BEGINSWITH %@)",
                                                    "General", "Scratch", "Mark")).firstMatch
        try require("the button that marks the box", 10) { mark.exists && mark.isEnabled }
        settle(0.5)
        shot("04-box-picked")
        mark.tap()
        try require("the second round, after the house played", 120) { shows(app, "Round 2 of") && button(app, "Shake").exists }
        settle(1)
        shot("05-second-round")

        try waitForButton(app, "Menu", timeout: 10).tap()
        let leave = try waitForButton(app, "Leave the table", timeout: 10)
        settle(1)
        shot("06-table-menu")
        leave.tap()
        let sure = button(app, "Leave"), resume = button(app, containing: "Resume game")
        try require("the title with the saved game", 20) {
            if sure.exists && sure.isHittable { sure.tap() }
            return resume.exists
        }
        // WebKit writes localStorage from its own process a moment later.
        settle(3)
        app.terminate()
        app = launch(reset: false)
        let saved = button(app, containing: "Resume game")
        try require("the saved game after the app was closed", 60) { saved.exists && saved.isHittable }
        try require("the launch splash to fade out", 15) { !app.descendants(matching: .any)["splash"].exists }
        // WebKit can drop a tap in the first second after a page load on a busy simulator: like a player, tap again if the
        // title is still there.
        settle(2)
        saved.tap()
        try require("the same table back", 40) {
            settle(2)
            if shows(app, "Round 2 of") { return true }
            if saved.exists && saved.isHittable { saved.tap() }
            return false
        }
        settle(1)
        shot("07-resumed")
    }

    /// A room on the real signalling server: name, code, share sheet; a Chromium player (the engine the Android app runs
    /// on) joins by code and the game starts for both.
    @MainActor
    func test3Room() throws {
        let e2e = Self.dir("BZ_E2E_DIR")
        let app = launch(reset: true)
        let create = try waitForButton(app, "Create room", timeout: 60)
        // The splash lies over the title for a moment more and takes the taps meant for it.
        try require("the launch splash to fade out", 15) { !app.descendants(matching: .any)["splash"].exists }
        create.tap()
        let open = app.buttons.matching(NSPredicate(format: "label ==[c] %@", "Open the room")).firstMatch
        // The first tap after a launch can get lost while a slow simulator is still busy; a person would tap again.
        if !open.waitForExistence(timeout: 6), create.exists, create.isHittable {
            print("note: tapped Create room twice")
            create.tap()
        }
        try require("the Open the room button", 20) { open.exists }
        let name = app.textFields.firstMatch
        try require("the name field", 10) { name.exists }
        enter("Phone", into: name, app: app, submit: false, typingShot: "08-host-keyboard")
        if open.exists && open.isHittable { open.tap() }
        var code = ""
        try require("a six-character room code (the room reached the signalling server)", 90) {
            code = roomCode(app) ?? ""
            return !code.isEmpty
        }
        print("app room \(code)")
        settle(1)
        shot("09-room")
        try waitForButton(app, "Invite", timeout: 10).tap()
        try require("the share sheet", 20) { shareSheetUp(app) }
        settle(2)
        shot("10-share-sheet")
        dismissShareSheet(app)
        try require("the share sheet to close", 10) { !shareSheetUp(app) }
        guard let dir = e2e else { throw XCTSkip("BZ_E2E_DIR is not set: the browser guest was skipped") }
        Self.write(code, to: dir, "app-room.txt")
        try require("ChromeGuest in the app's room", 120) { shows(app, "ChromeGuest") }
        settle(1)
        shot("11-room-guest")
        try waitForButton(app, "Start the game", timeout: 10).tap()
        try require("the online table", 30) { shows(app, "Round 1 of") }
        try require("the guest's word that it sits at the same table", 60) { Self.read(dir, "guest-dealt.txt") != nil }
        settle(1)
        shot("12-online-table")
    }

    /// The app's own links: a good code opens the join screen with it, a bad one says so.
    @MainActor
    func test4Links() throws {
        let app = launch(reset: true)
        try waitForButton(app, "Join a room", timeout: 60)
        guard #available(iOS 16.4, *) else { throw XCTSkip("XCUIApplication.open(_:) needs iOS 16.4") }
        app.open(URL(string: "bozo://entrar?sala=ABCDEF")!)
        try require("the join screen for ABCDEF", 30) {
            app.textFields.allElementsBoundByIndex.contains { ($0.value as? String) == "ABCDEF" }
        }
        settle(1)
        shot("13-join-from-link")
        app.open(URL(string: "bozo://entrar?sala=BAD")!)
        try require("the malformed-invite message", 30) { app.alerts.firstMatch.exists }
        settle(1)
        shot("14-bad-invite")
        app.alerts.firstMatch.buttons.firstMatch.tap()
    }

    /// -BZFailStart (test hook): every start-page load fails; the app says so with a Retry button.
    @MainActor
    func test5StartPageFails() throws {
        let app = launch(reset: false, extraArguments: ["-BZFailStart"])
        try require("the \"did not load\" message with Retry", 40) { app.alerts.firstMatch.buttons["Retry"].exists }
    }

    // MARK: - App

    @MainActor
    private func launch(reset: Bool, extraArguments: [String] = []) -> XCUIApplication {
        XCUIDevice.shared.orientation = .portrait
        let app = XCUIApplication()
        app.launchArguments = (reset ? ["-BZResetData"] : []) + extraArguments
        _ = addUIInterruptionMonitor(withDescription: "system permission alert") { alert in
            for label in ["Allow", "Allow While Using App"] {
                let b = alert.buttons[label]
                if b.exists { b.tap(); return true }
            }
            return false
        }
        app.launch()
        XCUIDevice.shared.orientation = .portrait
        return app
    }

    // MARK: - Queries (web content: labels are the visible text; CSS may upper-case it, so compare case-insensitively)

    @MainActor
    private func button(_ app: XCUIApplication, _ label: String) -> XCUIElement {
        app.buttons.matching(NSPredicate(format: "label ==[c] %@", label)).firstMatch
    }

    @MainActor
    private func button(_ app: XCUIApplication, containing text: String) -> XCUIElement {
        app.buttons.matching(NSPredicate(format: "label CONTAINS[c] %@", text)).firstMatch
    }

    @MainActor
    private func staticText(_ app: XCUIApplication, containing text: String) -> XCUIElement {
        app.staticTexts.matching(NSPredicate(format: "label CONTAINS[c] %@", text)).firstMatch
    }

    @MainActor
    private func shows(_ app: XCUIApplication, _ text: String) -> Bool {
        staticText(app, containing: text).exists
            || app.descendants(matching: .any).matching(NSPredicate(format: "label CONTAINS[c] %@", text)).firstMatch.exists
    }

    @MainActor
    private func field(_ app: XCUIApplication, placeholder: String) -> XCUIElement {
        app.textFields.matching(NSPredicate(format: "placeholderValue == %@ OR label == %@", placeholder, placeholder)).firstMatch
    }

    @MainActor
    private func fieldText(_ field: XCUIElement) -> String {
        let value = (field.value as? String) ?? ""
        return value == (field.placeholderValue ?? "") ? "" : value
    }

    /// The lobby's room code, the six-character text of #lobby-code.
    @MainActor
    private func roomCode(_ app: XCUIApplication) -> String? {
        let code = app.staticTexts.matching(NSPredicate(format: "label MATCHES %@", codePattern)).firstMatch
        return code.exists ? code.label : nil
    }

    @MainActor
    @discardableResult
    private func waitForButton(_ app: XCUIApplication, _ label: String, timeout: TimeInterval) throws -> XCUIElement {
        let b = button(app, label)
        try require("the \(label) button", timeout) { b.exists && b.isEnabled }
        return b
    }

    // MARK: - Typing

    /// Replaces a web text field's text by touch and the keyboard; `submit` ends with Return (the page's Enter).
    /// `typingShot` names a screenshot taken with the text typed and the field still focused (keyboard-safe layout).
    @MainActor
    private func enter(_ text: String, into field: XCUIElement, app: XCUIApplication, submit: Bool, typingShot: String? = nil) {
        let existing = fieldText(field)
        // Tap near the right edge so the caret lands after any existing text.
        field.coordinate(withNormalizedOffset: CGVector(dx: 0.9, dy: 0.5)).tap()
        if !poll(5, until: { app.keyboards.count > 0 }) {
            field.tap()
            _ = poll(5, until: { app.keyboards.count > 0 })
        }
        let deletes = String(repeating: XCUIKeyboardKey.delete.rawValue, count: existing.count)
        app.typeText(deletes + text)
        if let typingShot = typingShot {
            settle(1)
            print("keyboards on screen while typing: \(app.keyboards.count)")
            shot(typingShot)
        }
        if submit { app.typeText("\n") }
    }

    /// Closes the software keyboard: the form bar's Done, else a tap on the screen's heading (blurs the field). The
    /// heading is matched whole so the tap never lands on a button whose text merely contains it.
    @MainActor
    private func dismissKeyboard(_ app: XCUIApplication, tapping heading: String) {
        guard app.keyboards.count > 0 else { return }
        let done = button(app, "Done")
        if done.exists && done.isHittable { done.tap() }
        if poll(3, until: { app.keyboards.count == 0 }) { return }
        let text = app.staticTexts.matching(NSPredicate(format: "label ==[c] %@", heading)).firstMatch
        if text.exists && text.isHittable { text.tap() }
        _ = poll(3, until: { app.keyboards.count == 0 })
    }

    // MARK: - Share sheet

    @MainActor
    private func shareSheetUp(_ app: XCUIApplication) -> Bool {
        app.otherElements["ActivityListView"].exists
            || app.navigationBars["UIActivityContentView"].exists
            || button(app, "Close").exists
    }

    @MainActor
    private func dismissShareSheet(_ app: XCUIApplication) {
        for label in ["Close", "Cancel"] {
            let b = button(app, label)
            if b.exists && b.isHittable { b.tap(); break }
        }
        if poll(5, until: { !shareSheetUp(app) }) { return }
        app.coordinate(withNormalizedOffset: CGVector(dx: 0.5, dy: 0.03)).tap()
        if poll(5, until: { !shareSheetUp(app) }) { return }
        app.swipeDown()
        _ = poll(5, until: { !shareSheetUp(app) })
    }

    // MARK: - Waiting and screenshots

    @MainActor
    @discardableResult
    private func poll(_ timeout: TimeInterval, every interval: TimeInterval = 0.5, until condition: () -> Bool) -> Bool {
        let end = Date().addingTimeInterval(timeout)
        while true {
            if condition() { return true }
            if Date() >= end { return false }
            RunLoop.current.run(until: Date().addingTimeInterval(interval))
        }
    }

    @MainActor
    private func settle(_ seconds: TimeInterval) {
        RunLoop.current.run(until: Date().addingTimeInterval(seconds))
    }

    /// Waits for `condition`; on timeout takes a FAIL screenshot and throws a failure naming `what`.
    @MainActor
    private func require(_ what: String, _ timeout: TimeInterval, _ condition: () -> Bool) throws {
        if poll(timeout, until: condition) { return }
        failShots += 1
        shot("FAIL-\(testName)-\(failShots)")
        throw UITestFailure(description: "timed out after \(Int(timeout)) s waiting for \(what)")
    }

    /// The method name, e.g. "test3LobbyCreated" from "-[BozoDeBotecoUITests test3LobbyCreated]".
    private var testName: String {
        let words = name.split(separator: " ")
        return String((words.last ?? Substring(name)).filter { $0.isLetter || $0.isNumber })
    }

    /// Screenshot of the whole screen (share sheets and alerts included): an attachment kept in the result bundle,
    /// and a PNG in BZ_SHOTS_DIR.
    @MainActor
    private func shot(_ name: String) {
        let screenshot = XCUIScreen.main.screenshot()
        let attachment = XCTAttachment(screenshot: screenshot)
        attachment.name = name
        attachment.lifetime = .keepAlways
        add(attachment)
        guard let dir = BozoDeBotecoUITests.dir("BZ_SHOTS_DIR") else { return }
        do {
            try screenshot.pngRepresentation.write(to: dir.appendingPathComponent("\(name).png"))
        } catch {
            print("could not write \(name).png: \(error)")
        }
    }

    // MARK: - Host files

    private static func dir(_ key: String) -> URL? {
        guard let path = ProcessInfo.processInfo.environment[key], !path.isEmpty else { return nil }
        let url = URL(fileURLWithPath: path, isDirectory: true)
        try? FileManager.default.createDirectory(at: url, withIntermediateDirectories: true)
        return url
    }

    private static func write(_ text: String, to dir: URL, _ name: String) {
        do {
            try (text + "\n").write(to: dir.appendingPathComponent(name), atomically: true, encoding: .utf8)
            print("wrote \(name): \(text)")
        } catch {
            print("could not write \(name): \(error)")
        }
    }

    private static func read(_ dir: URL, _ name: String) -> String? {
        guard let text = try? String(contentsOf: dir.appendingPathComponent(name), encoding: .utf8) else { return nil }
        return text.trimmingCharacters(in: .whitespacesAndNewlines)
    }
}
