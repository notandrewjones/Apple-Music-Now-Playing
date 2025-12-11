tell application "Music"
    if it is running and player state is playing then
        set trackName to name of current track
        set trackArtist to artist of current track
        set trackAlbum to album of current track
        set totalSeconds to duration of current track
        set elapsedSeconds to player position
        set remainingSeconds to totalSeconds - elapsedSeconds

        -- Safe artwork handling
        set base64Art to ""
        try
            set artData to data of artwork 1 of current track
            
            -- write raw art to file
            set tempFile to POSIX path of (path to temporary items folder) & "artwork_temp"
            set fileRef to open for access tempFile with write permission
            set eof of fileRef to 0
            write artData to fileRef
            close access fileRef
            
            -- convert to PNG
            set pngFile to tempFile & ".png"
            do shell script "sips -s format png " & quoted form of tempFile & " --out " & quoted form of pngFile
            
            -- base64 encode
            set base64Art to do shell script "base64 < " & quoted form of pngFile
        end try

        return "{\"title\":\"" & trackName & "\",\"artist\":\"" & trackArtist & "\",\"album\":\"" & trackAlbum & "\",\"total\":" & totalSeconds & ",\"elapsed\":" & elapsedSeconds & ",\"remaining\":" & remainingSeconds & ",\"art\":\"" & base64Art & "\"}"
    else
        return "{\"playing\":false}"
    end if
end tell
