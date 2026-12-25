import SwiftUI
import XCTest
@testable import Caley

@MainActor
final class AppLockTests: XCTestCase {
    private let key = "appLockEnabled"
    private var saved: Any?

    override func setUp() async throws { saved = UserDefaults.standard.object(forKey: key) }

    override func tearDown() async throws {
        UserDefaults.standard.set(saved, forKey: key)
        _ = AppLock() // puts `SharedStore.hideAmounts` back to match
    }

    private func lock(on: Bool) -> AppLock {
        UserDefaults.standard.set(on, forKey: key)
        return AppLock()
    }

    func testAColdLaunchIsCoveredUntilItIsUnlocked() {
        XCTAssertTrue(lock(on: true).covers(signedIn: true, phase: .active))
    }

    func testAnUnlockedAppIsCoveredOnlyWhenItIsNotInFront() {
        let lock = lock(on: true)
        lock.signedOut() // starts the next session unlocked
        XCTAssertFalse(lock.covers(signedIn: true, phase: .active))
        XCTAssertTrue(lock.covers(signedIn: true, phase: .inactive))
        XCTAssertTrue(lock.covers(signedIn: true, phase: .background))
    }

    func testNothingIsCoveredWhenSignedOutOrWithTheLockOff() {
        XCTAssertFalse(lock(on: true).covers(signedIn: false, phase: .active))
        XCTAssertFalse(lock(on: false).covers(signedIn: true, phase: .background))
    }
}
