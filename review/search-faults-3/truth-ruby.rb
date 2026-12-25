# Ruby's own parser: calls with and without brackets, and names alone that are no local variable ("vcall"). ruby truth-ruby.rb <repo> < paths
require 'ripper'; require 'json'; repo = ARGV[0]
STDIN.each_line(chomp: true) do |p|
  next unless p.end_with?('.rb'); s = Ripper.sexp(File.read("#{repo}/#{p}", encoding: 'UTF-8')) rescue nil; (puts JSON[[p]]; next) if s.nil?
  e = ->(t, k) { puts JSON[[p, t[2][0], t[1], k]] if t.is_a?(Array) && %i[@ident @const].include?(t[0]) }; st = [s]
  until st.empty?
    n = st.pop; case n[0] when :vcall then e.(n[1], 'bare') when :fcall then e.(n[1], 'call') when :command then e.(n[1], 'command') when :command_call, :call then e.(n[3], 'command')
    when :bare_assoc_hash, :hash, :assoclist_from_args then (n[1].is_a?(Array) ? n[1] : []).each { |a| puts JSON[[p, a[1][2][0], a[1][1].chomp(':'), 'short-hash']] if a.is_a?(Array) && a[0] == :assoc_new && a[2].nil? && a[1][0] == :@label } end if n[0].is_a?(Symbol)
    n.each { |c| st << c if c.is_a?(Array) }
  end
end
