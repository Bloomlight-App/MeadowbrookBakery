require "minitest_helper"

class TestPages < Bridgetown::Test
  PAGES = {
    "/" => { heading: "Artisanal precision in every loaf", nav_key: "home" },
    "/shop/" => { heading: "Our Bakes", nav_key: "shop" },
    "/events/" => { heading: "Community Events", nav_key: "events" },
  }.freeze

  PAGES.each do |path, expected|
    describe path do
      it "renders its heading" do
        html get path

        expect(document.query_selector("h1").text).must_include expected[:heading]
      end

      it "marks only its own nav link as current" do
        html get path

        current = document.query_selector_all("nav a[aria-current='page']")
        expect(current.length).must_equal 1
        expect(current.first["data-path"]).must_equal expected[:nav_key]
      end
    end
  end

  describe "home" do
    it "names the owner in Our Story" do
      html get "/"

      expect(document.query_selector("#our-story").text).must_include "Nick Esposito"
    end

    it "puts the bakery's own address in front of visitors" do
      html get "/"

      expect(document.query_selector("main a[href^='mailto:']")["href"]).must_equal "mailto:hello@meadowbrookbakery.com"
    end

    it "gives that address a phone number beside it" do
      html get "/"

      expect(document.query_selector("main a[href^='tel:']")["href"]).must_equal "tel:+15035550100"
    end

    it "links to Bloomlight and its demo report from the footer" do
      html get "/"

      links = document.query_selector_all("footer a").to_h { |link| [link.text.strip, link["href"]] }
      expect(links["Bloomlight"]).must_equal "https://bloomlight.app/"
      expect(links["View the demo report"]).must_equal "https://bloomlight.app/sample-report"
    end

    it "repeats the address in the footer" do
      html get "/"

      expect(document.query_selector("footer a[href^='mailto:']")["href"]).must_equal "mailto:hello@meadowbrookbakery.com"
    end
  end

  describe "shop" do
    it "lists every product from the data file" do
      html get "/shop/"

      names = document.query_selector_all("article h3").map(&:text)
      expect(names).must_equal ["Country Sourdough", "Butter Croissant", "Olive Focaccia", "Danish Rye"]
    end

    it "renders a badge only for products that define one" do
      html get "/shop/"

      badges = document.query_selector_all("article .absolute.top-3 span").map { _1.text.strip }
      expect(badges).must_equal %w[Bestseller Vegan]
    end
  end

  describe "events" do
    it "lists every event from the data file" do
      html get "/events/"

      titles = document.query_selector_all("article h2").map(&:text)
      expect(titles).must_equal ["Sourdough Fundamentals", "Autumn Pastry Premiere", "Harvest Community Dinner"]
    end

    it "gives each event its own call to action" do
      html get "/events/"

      # The trailing icon is a Material Symbols ligature, so it shows up in the
      # link's text too — take the label line only.
      ctas = document.query_selector_all("article a[aria-label]").map do
        _1.text.split("\n").map(&:strip).reject(&:empty?).first
      end
      expect(ctas).must_equal ["Register", "Learn More", "Reserve Seat"]
    end
  end

  describe "/lab/contrast/" do
    it "renders its heading" do
      html get "/lab/contrast/"

      expect(document.query_selector("h1").text).must_include "Contrast Lab"
    end

    it "shows what Lighthouse reports on every case" do
      html get "/lab/contrast/"

      results = document.query_selector_all("article [data-scan]").map { _1["data-scan"] }
      expect(results.tally).must_equal("passes" => 2, "fails" => 7, "skipped" => 5)
    end

    it "shows what Bloomlight shows on every case" do
      html get "/lab/contrast/"

      shown = document.query_selector_all("[data-bloomlight-finding]").to_h do
        [_1.ancestors("article").first["id"], JSON.parse(_1["data-bloomlight-finding"])]
      end
      expect(shown.length).must_equal 14
      expect(shown["case-3"]["title"]).must_match(/Baked before sunrise.+ is hard to read\z/)
      expect(shown["case-3"]["contrast"]["ratio"]).must_equal 3.36
      expect(shown["case-3"]["measured"]["ratio"]).must_equal 11.07
    end

    it "says on screen when the scan missed a problem" do
      html get "/lab/contrast/"

      missed = JSON.parse(document.query_selector("#case-5 [data-bloomlight-finding]")["data-bloomlight-finding"])
      expect(missed["live"]).must_equal "1.15:1, fails"
      expect(missed["statusNote"]).must_include "The scan missed it"
    end

    it "hands the fixer the background behind a card the scan cannot see into" do
      html get "/lab/contrast/"

      backgrounds = document.query_selector("script[data-backgrounds]")["data-backgrounds"]
      get "#{backgrounds}case-3.png"
      expect(last_response.content_type).must_equal "image/png"
    end

    it "offers the checker on its own, starting from the bakery's colors" do
      html get "/lab/contrast/"

      checker = document.query_selector("main [data-baseline='keep'] [data-lab-contrast-checker]")
      expect([checker["data-foreground"], checker["data-background"]]).must_equal ["#ffffff", "#315c45"]
    end

    it "is left out of the deliberately broken baseline" do
      html get "/lab/contrast/"

      expect(document.query_selector("main [data-baseline='keep']")).wont_be_nil
    end
  end
end
