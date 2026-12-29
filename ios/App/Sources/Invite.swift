import Foundation

/// Reads a room code from the app's own link, bozo://entrar?sala=CODE. A port of the Android app's Invite.java.
enum Invite {
    /// Where the public web build lives, ending in "/".
    static let site = "https://veigapunk.github.io/bozo-de-boteco/"

    enum Link: Equatable {
        /// An invite whose room code is missing or malformed.
        case malformed
        /// A valid room code, normalised.
        case room(String)
    }

    /// The format src/net.js newRoomCode() produces: six characters, no 0/O or 1/I/L.
    private static let alphabet = Set("ABCDEFGHJKMNPQRSTUVWXYZ23456789")

    static func parse(_ url: URL) -> Link {
        guard let parts = URLComponents(url: url, resolvingAgainstBaseURL: false),
              parts.scheme?.lowercased() == "bozo", parts.host?.lowercased() == "entrar"
        else { return .malformed }
        return normalize(parts.queryItems?.first(where: { $0.name == "sala" })?.value)
    }

    static func normalize(_ room: String?) -> Link {
        let code = (room ?? "").trimmingCharacters(in: .whitespacesAndNewlines).uppercased()
        guard code.count == 6, code.allSatisfy(alphabet.contains) else { return .malformed }
        return .room(code)
    }
}
