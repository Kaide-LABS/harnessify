# Calls in Ruby files by Ruby's own parser, as in the second review, with one more kind: vcall = "foo" alone. ruby truth-ruby.rb <repo> < paths
require 'ripper'; require 'json'
repo = ARGV[0]
STDIN.each_line(chomp: true) do |p|
  src = File.read("#{repo}/#{p}", encoding: 'UTF-8') rescue next
  s = Ripper.sexp(src) rescue nil
  (puts JSON[[p]]; next) if s.nil?
  st = [[s, nil]]
  emit = ->(tok, k) { puts JSON[[p, tok[2][0], tok[1], k]] if tok.is_a?(Array) && [:@ident, :@const].include?(tok[0]) }
  until st.empty?
    n, up = st.pop
    next unless n.is_a?(Array)
    case n[0]
    when :method_add_arg then f = n[1]; paren = n[2].is_a?(Array) && n[2][0] == :arg_paren; emit.(f[0] == :fcall ? f[1] : f[3], 'call') if f.is_a?(Array) && paren && %i[fcall call].include?(f[0])
    when :command then emit.(n[1], 'command')
    when :command_call then emit.(n[3], 'command')
    when :vcall then emit.(n[1], 'vcall')
    when :call then emit.(n[3], 'bare') unless up == :method_add_arg
    end
    n.each { |c| st << [c, n[0]] if c.is_a?(Array) }
  end
end
