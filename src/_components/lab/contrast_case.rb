class Lab::ContrastCase < Bridgetown::Component
  REQUIRED = 4.5
  SUMMARY = "There isn't enough contrast between the color of your text and the background it's on, " \
            "making it difficult or impossible to read for some visitors.".freeze
  SCAN_CLASSES = {
    "fails" => "bg-error-container text-on-error-container",
    "passes" => "bg-primary-fixed text-on-primary-fixed",
    "skipped" => "bg-surface-container-high text-on-surface-variant",
  }.freeze

  def initialize(number:, title:, note:, reading:)
    @number, @title, @note, @reading = number, title, note, reading
  end

  def scan = @reading["scan"]

  def scan_label
    skipped? ? "Not checked" : "#{scan["ratio"]}:1 · #{scan["result"]}"
  end

  def scan_classes = SCAN_CLASSES.fetch(scan["result"])

  def bloomlight_json = (@reading["contrast"] ? finding : no_finding).to_json

  private

  def skipped? = scan["result"] == "skipped"

  def measured = @reading["measured"]

  def target = { selector: @reading["selector"], label: @reading["label"] }

  def finding
    { title: "“#{@reading["label"]}” is hard to read", summary: SUMMARY, impact: "Moderate", **target,
      contrast: @reading["contrast"].to_h.merge("ratio" => scan["ratio"]), measured: measured.to_h, }
  end

  def no_finding
    passes = measured["ratio"] >= REQUIRED
    { title: "No contrast finding", summary: unflagged_summary, **target,
      scan: skipped? ? "Not checked" : "#{scan["ratio"]}:1, passes",
      live: "#{measured["ratio"]}:1, #{passes ? "passes" : "fails"}",
      statusNote: ("On screen this fails. The scan missed it, so it never became a finding." unless passes), }.compact
  end

  def unflagged_summary
    return "The scan checked this text and found no problem." unless skipped?

    "The scan could not tell what is behind this text because of #{scan["reason"]}, so it did not report it."
  end
end
