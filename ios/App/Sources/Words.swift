import Foundation

/// The shell's few words, in Portuguese when the phone is in Portuguese and in English otherwise, as on Android
/// (res/values-pt and res/values). Everything else the player reads comes from the game's src/i18n.js.
enum Words {
    private static let portuguese = Locale.preferredLanguages.first?.lowercased().hasPrefix("pt") ?? false
    private static func pick(_ pt: String, _ en: String) -> String { portuguese ? pt : en }

    static let shareTitle = pick("Chamar para a mesa", "Invite to the table")
    static let badInvite = pick("Esse convite não tem um código de sala válido.", "That invite link has no valid room code.")
    static let switchText = pick("Você sai da mesa em que está agora.", "This leaves the table you are at now.")
    static let join = pick("Entrar", "Join")
    static let stay = pick("Ficar", "Stay")
    static let noApp = pick("Nenhum app abre esse link.", "No app can open this link.")
    static let notLoaded = pick("O jogo não carregou.", "The game did not load.")
    static let retry = pick("Tentar de novo", "Retry")
    static func switchTitle(_ code: String) -> String { pick("Entrar na sala \(code)?", "Join room \(code)?") }
}
