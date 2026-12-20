import SwiftUI

/// Pick dates from the phone's calendar to paint as work days. Shows the events in a date range,
/// lets you narrow them by title, and adds the ticked dates that aren't painted yet.
struct CalendarImportView: View {
    let painted: Painted
    let initialStart: Date
    let initialEnd: Date
    let onAdd: (_ dates: [String], _ suggestedName: String?) -> Void

    @Environment(\.dismiss) private var dismiss
    @Environment(\.openURL) private var openURL
    @State private var reader = CalendarReader()
    @State private var allowed = false
    @State private var asked = false
    @State private var start: Date
    @State private var end: Date
    @State private var filter = ""
    @State private var events: [CalendarEvent] = []
    @State private var chosen: Set<String> = []
    @State private var choices: [CalendarChoice] = []
    /// Calendars to read; empty means all of them. Remembered, since you usually keep work in one.
    @State private var calendarIDs: Set<String> = Set(UserDefaults.standard.stringArray(forKey: "importCalendarIDs") ?? [])

    init(painted: Painted, start: Date, end: Date, onAdd: @escaping ([String], String?) -> Void) {
        self.painted = painted
        initialStart = start
        initialEnd = end
        self.onAdd = onAdd
        _start = State(initialValue: start)
        _end = State(initialValue: end)
    }

    private var days: [CalendarDay] { CalendarImport.days(from: events, matching: filter) }
    private var fresh: [CalendarDay] { days.filter { painted[$0.date] == nil } }
    private var toAdd: [String] { fresh.map(\.date).filter(chosen.contains) }

    var body: some View {
        NavigationStack {
            Group {
                if allowed { list } else { permission }
            }
            .background(Color.canvas)
            .navigationTitle("Add from calendar")
            .navigationBarTitleDisplayMode(.inline)
            .toolbar {
                ToolbarItem(placement: .cancellationAction) { Button("Cancel") { dismiss() } }
            }
            .safeAreaInset(edge: .bottom) { if allowed { addBar } }
        }
        .task {
            allowed = reader.authorized
            if allowed { load() }
        }
        .onChange(of: start) { reload() }
        .onChange(of: end) { reload() }
        .onChange(of: filter) { selectAll() }
    }

    // MARK: Permission

    private var permission: some View {
        VStack(spacing: 14) {
            Image(systemName: "calendar.badge.clock")
                .font(.system(size: 34))
                .foregroundStyle(Color.brand)
                .accessibilityHidden(true)
            Text("Pick work days from your calendar").caleyFont(.heading).foregroundStyle(.ink)
                .multilineTextAlignment(.center)
            Text("Caley reads your events to suggest dates. It never changes your calendar, and nothing leaves your phone except the days you choose.")
                .caleyFont(.label)
                .foregroundStyle(.ink2)
                .multilineTextAlignment(.center)
            if reader.denied {
                Text("Calendar access is off for Caley.").caleyFont(.caption).foregroundStyle(.ink2)
                Button("Open Settings") {
                    if let url = URL(string: UIApplication.openSettingsURLString) { openURL(url) }
                }
                .buttonStyle(CaleyButtonStyle(.primary, size: .large))
            } else {
                Button("Allow calendar access") {
                    Task {
                        allowed = await reader.requestAccess()
                        asked = true
                        if allowed { load() }
                    }
                }
                .buttonStyle(CaleyButtonStyle(.primary, size: .large))
            }
        }
        .padding(28)
        .frame(maxWidth: 460)
        .frame(maxWidth: .infinity, maxHeight: .infinity)
    }

    // MARK: List

    private var list: some View {
        ScrollView {
            VStack(alignment: .leading, spacing: 16) {
                VStack(alignment: .leading, spacing: 8) {
                    Surface {
                        if choices.count > 1 {
                            calendarsRow
                            SurfaceDivider(inset: 16)
                        }
                        dateRow("From") { DatePicker("From", selection: $start, in: ...end, displayedComponents: .date) }
                        SurfaceDivider(inset: 16)
                        dateRow("To") { DatePicker("To", selection: $end, in: start..., displayedComponents: .date) }
                        SurfaceDivider(inset: 16)
                        TextField("Only events containing…", text: $filter)
                            .textInputAutocapitalization(.never)
                            .autocorrectionDisabled()
                            .caleyFont(.body)
                            .foregroundStyle(.ink)
                            .frame(minHeight: 52)
                            .padding(.horizontal, 16)
                    }
                    Text("Narrow by the job's name to skip dentist appointments and birthdays.")
                        .caleyFont(.caption).foregroundStyle(.ink2)
                        .padding(.horizontal, 4)
                }

                Surface {
                    if days.isEmpty {
                        SurfaceSection {
                            Text(filter.isEmpty ? "No events in this range." : "No events match.")
                                .caleyFont(.label).foregroundStyle(.ink2)
                        }
                    } else {
                        SurfaceSection(padding: EdgeInsets(top: 6, leading: 16, bottom: 6, trailing: 16)) {
                            HStack {
                                Text("\(days.count) \(days.count == 1 ? "day" : "days") with events")
                                    .caleyFont(.label, weight: .semibold).foregroundStyle(.ink)
                                    .accessibilityAddTraits(.isHeader)
                                Spacer()
                                if !fresh.isEmpty {
                                    Button(toAdd.count == fresh.count ? "Select none" : "Select all") {
                                        if toAdd.count == fresh.count { chosen = [] } else { selectAll() }
                                    }
                                    .buttonStyle(.caleyLink)
                                }
                            }
                            .frame(minHeight: 44)
                        }
                        ForEach(days) { day in
                            SurfaceDivider(inset: 16)
                            row(day)
                        }
                    }
                }
            }
            .padding(16)
            .readableWidth()
        }
    }

    private func dateRow<Picker: View>(_ label: String, @ViewBuilder _ picker: () -> Picker) -> some View {
        HStack {
            Text(label).caleyFont(.body).foregroundStyle(.ink)
            Spacer(minLength: 8)
            picker().labelsHidden().tint(.brand)
        }
        .frame(minHeight: 52)
        .padding(.horizontal, 16)
    }

    private func row(_ day: CalendarDay) -> some View {
        let already = painted[day.date] != nil
        let on = chosen.contains(day.date)
        return Button {
            if on { chosen.remove(day.date) } else { chosen.insert(day.date) }
        } label: {
            HStack(spacing: 12) {
                Image(systemName: already ? "checkmark.circle.fill" : on ? "checkmark.circle.fill" : "circle")
                    .font(.title3)
                    .foregroundStyle(already ? Color.ink3 : on ? Color.brand : Color.rule)
                    .accessibilityHidden(true)
                VStack(alignment: .leading, spacing: 2) {
                    Text(label(day.date)).caleyFont(.body, weight: .medium).foregroundStyle(already ? Color.ink3 : Color.ink)
                    if !day.titles.isEmpty {
                        Text(day.titles.joined(separator: ", "))
                            .caleyFont(.caption)
                            .foregroundStyle(.ink2)
                            .lineLimit(2)
                            .multilineTextAlignment(.leading)
                    }
                }
                Spacer(minLength: 8)
                if already { Text("Painted").caleyFont(.caption).foregroundStyle(.ink3) }
            }
            .padding(.horizontal, 16)
            .padding(.vertical, 10)
            .frame(minHeight: 52)
            .contentShape(Rectangle())
        }
        .buttonStyle(RowPressStyle())
        .disabled(already)
        .accessibilityAddTraits(on ? .isSelected : [])
    }

    private var addBar: some View {
        VStack(spacing: 0) {
            SurfaceDivider()
            Button {
                let titles = fresh.filter { chosen.contains($0.date) }.flatMap(\.titles)
                onAdd(toAdd, CalendarImport.suggestedName(from: titles))
                dismiss()
            } label: {
                Text(toAdd.isEmpty ? "Add work days" : "Add \(toAdd.count) work \(toAdd.count == 1 ? "day" : "days")")
            }
            .buttonStyle(CaleyButtonStyle(.primary, size: .large, fullWidth: true))
            .disabled(toAdd.isEmpty)
            .padding(.horizontal, 16)
            .padding(.vertical, 10)
        }
        .background(Color.surface.ignoresSafeArea(edges: .bottom))
    }

    // MARK: Helpers

    private func label(_ date: String) -> String {
        DateOnly.parse(date).map { DateOnly.format($0, .dateTime.weekday(.abbreviated).day().month(.abbreviated)) } ?? date
    }

    private func load() {
        choices = reader.calendars()
        // A remembered calendar that has since gone shouldn't leave you reading nothing
        calendarIDs = calendarIDs.intersection(choices.map(\.id))
        reload()
    }

    private func reload() {
        events = reader.events(from: start, to: end, only: calendarIDs)
        selectAll()
    }

    /// Which calendars to read. Keeping work in one calendar makes the list only your work.
    private var calendarsRow: some View {
        Menu {
            Button { setCalendars([]) } label: {
                Label("All calendars", systemImage: calendarIDs.isEmpty ? "checkmark" : "")
            }
            Divider()
            ForEach(choices) { choice in
                Button { toggle(choice.id) } label: {
                    Label(choice.account.isEmpty || choice.account == choice.title ? choice.title : "\(choice.title) · \(choice.account)",
                          systemImage: calendarIDs.contains(choice.id) ? "checkmark" : "")
                }
            }
        } label: {
            HStack {
                Text("Calendars").caleyFont(.body).foregroundStyle(.ink)
                Spacer()
                Text(calendarSummary).caleyFont(.body).foregroundStyle(.ink2).lineLimit(1)
                Image(systemName: "chevron.up.chevron.down").font(.caption.weight(.semibold)).foregroundStyle(.ink3)
            }
            .frame(minHeight: 52)
            .padding(.horizontal, 16)
            .contentShape(Rectangle())
        }
        .tint(.ink)
    }

    private var calendarSummary: String {
        if calendarIDs.isEmpty { return "All" }
        let names = choices.filter { calendarIDs.contains($0.id) }.map(\.title)
        return names.count == 1 ? names[0] : "\(names.count) calendars"
    }

    private func toggle(_ id: String) {
        var next = calendarIDs
        if next.contains(id) { next.remove(id) } else { next.insert(id) }
        setCalendars(next)
    }

    private func setCalendars(_ ids: Set<String>) {
        calendarIDs = ids
        UserDefaults.standard.set(Array(ids), forKey: "importCalendarIDs")
        reload()
    }

    private func selectAll() {
        chosen = Set(fresh.map(\.date))
    }
}
