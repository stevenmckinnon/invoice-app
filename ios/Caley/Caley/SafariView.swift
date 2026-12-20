import SafariServices
import SwiftUI

/// A web page shown inside the app, so reading it doesn't send you off to Safari.
struct SafariView: UIViewControllerRepresentable {
    let url: URL

    func makeUIViewController(context: Context) -> SFSafariViewController {
        let controller = SFSafariViewController(url: url)
        controller.preferredControlTintColor = UIColor(Color.brand)
        controller.dismissButtonStyle = .done
        return controller
    }

    func updateUIViewController(_ controller: SFSafariViewController, context: Context) {}
}

enum LegalPage {
    /// The privacy policy and terms, on whichever server this build talks to
    static var url: URL { Config.baseURL.appending(path: "legal") }
}

extension View {
    /// Opens the privacy policy and terms over the current screen while `isPresented` is true
    func legalPage(isPresented: Binding<Bool>) -> some View {
        sheet(isPresented: isPresented) {
            SafariView(url: LegalPage.url).ignoresSafeArea()
        }
    }
}
