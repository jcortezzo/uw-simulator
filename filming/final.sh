# final.sh <name> <folder>: the small file for a PR description and the full one, without any hidden details about this PC
cd "$2" || exit 1; n=$1; C="-map_metadata -1 -map_chapters -1 -fflags +bitexact -flags:v +bitexact -flags:a +bitexact -movflags +faststart -pix_fmt yuv420p -color_range tv -colorspace bt709 -color_primaries bt709 -color_trc bt709"
V="scale=1280:-2:flags=lanczos,fps=30"; X="-c:v libx264 -preset fast -threads 4 -b:v 1430k -maxrate 3200k -bufsize 5000k"
ffmpeg -hide_banner -v error -y -i $n.mp4 -vf "$V" $X -pass 1 -passlogfile p_$n -an -f null NUL && ffmpeg -hide_banner -v error -y -i $n.mp4 -vf "$V" $X -pass 2 -passlogfile p_$n -c:a aac -b:a 112k $C ${n}_small.mp4 && echo "$n small $(stat -c %s ${n}_small.mp4)"
ffmpeg -hide_banner -v error -y -i $n.mp4 -c:v libx264 -preset veryfast -threads 4 -crf 23 -maxrate 17M -bufsize 30M -c:a aac -b:a 192k $C ${n}_full.mp4 && echo "$n full $(stat -c %s ${n}_full.mp4)"
