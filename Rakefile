require "bridgetown"

Bridgetown.load_tasks

# Run rake without specifying any command to execute a deploy build by default.
task default: :deploy

#
# Standard set of tasks, which you can customize if you wish:
#
desc "Build the Bridgetown site for deployment"
task :deploy => [:clean, "frontend:build"] do
  Bridgetown::Commands::Build.start
end

desc "Build the site, then the baseline variant alongside it under /baseline"
task :deploy_with_baseline => :deploy do
  # A separate process on purpose: the configuration is read once per boot, and
  # the baseline needs its own base_path and destination.
  sh "BLOOMLIGHT_BASELINE=1 bin/bridgetown build"
  # esbuild writes the bundles straight into output/_bridgetown rather than
  # through the Bridgetown build, so the baseline's copy has to be put under
  # its own base_path by hand.
  cp_r "output/_bridgetown", "output/baseline/"
end

desc "Build the site in a test environment"
task :test do
  ENV["BRIDGETOWN_ENV"] = "test"
  Bridgetown::Commands::Build.start
end

# minitest lives in the :test bundle group, which deploys leave out. Without
# this guard the whole Rakefile fails to load there, taking the build tasks with
# it — and the deploy runs through Rake.
begin
  require "minitest/test_task"
  Minitest::TestTask.create(:test) do |t| # add on to the test task
    t.warning = false
  end
rescue LoadError
  nil
end

desc "Runs the clean command"
task :clean do
  Bridgetown::Commands::Clean.start
end

namespace :frontend do
  desc "Build the frontend with esbuild for deployment"
  task :build do
    sh "npm run esbuild"
  end

  desc "Watch the frontend with esbuild during development"
  task :dev do
    sh "npm run esbuild-dev"
  rescue Interrupt
  end
end

#
# Add your own Rake tasks here! You can use `environment` as a prerequisite
# in order to write automations or other commands requiring a loaded site.
#
# task :my_task => :environment do
#   puts site.root_dir
#   automation do
#     say_status :rake, "I'm a Rake tast =) #{site.config.url}"
#   end
# end

desc "Copy the Bloomlight extension's page scripts the contrast lab demo runs on"
task :vendor_bloomfx, [:build] do |_task, args|
  build = Pathname(args[:build] || "../../bloomfx/build/chrome")
  target = Pathname("src/lab/bloomfx")
  files = %w[highlight.css panel.css contrast-editor.css panel.js element-finder.js contrast-reading.js
             highlight.js contrast-editor.js contrast color-converter images/icon-48.png]
  rm_rf target
  mkdir_p target
  files.each do |file|
    mkdir_p target.join(file).dirname
    cp_r build.join(file), target.join(file)
  end
end

desc "Sample the backgrounds behind the contrast lab's shaded cards, so the fixer can shade them without the extension"
task :lab_backgrounds, [:url] do |_task, args|
  require "nokolexbor"
  require "tmpdir"

  page = "#{args[:url] || "http://localhost:4000/lab/contrast/"}?backgrounds"
  chrome = ENV.fetch("CHROME", "/Applications/Google Chrome.app/Contents/MacOS/Google Chrome")
  flags = %w[--headless=new --hide-scrollbars --force-device-scale-factor=1 --window-size=1280,6000]
  target = Pathname("src/lab/backgrounds")

  Dir.mktmpdir do |directory|
    shot = File.join(directory, "lab.png")
    dom = IO.popen([chrome, *flags, "--dump-dom", page], err: File::NULL, &:read)
    sh chrome, *flags, "--screenshot=#{shot}", page, err: File::NULL
    cards = Nokolexbor::HTML(dom).css("article[data-background]")
    abort "No shaded cards at #{page}. Is the site running?" if cards.empty?

    rm_rf target
    mkdir_p target
    cards.each do |card|
      x, y, width, height = card["data-background"].split.map(&:to_i)
      # The fixer measures at most 4,096 pixels, so the sample is no bigger.
      sh "magick", shot, "-crop", "#{width}x#{height}+#{x}+#{y}", "+repage", "-resize", "4096@>",
         target.join("#{card["id"]}.png").to_s
    end
  end
end
