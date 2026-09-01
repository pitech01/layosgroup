import React, { useState, useEffect, useRef } from 'react';
import toast from 'react-hot-toast';
import { 
    Search, Hash, Users, Circle, Trash2,
    Plus, Filter, X, Info, 
    Megaphone, Loader2
} from 'lucide-react';
import { useNavigate } from 'react-router-dom';
import { useAuth } from '../../context/AuthContext';
import echo from '../../utils/echo';
import MessageCard from '../../components/channel/MessageCard';
import type { Message } from '../../components/channel/MessageCard';
import ChatInput from '../../components/channel/ChatInput';

interface Channel {
    id: string;
    title: string;
    unread?: number;
    type: 'channel' | 'dm';
    status?: 'online' | 'offline' | 'away';
    avatar?: string;
    description?: string;
    participants?: number;
}

interface ChatMessage {
    id: string;
    parentId?: string | null;
    senderId?: string;
    user: {
        id: number | string;
        name: string;
        avatar: string;
        role?: 'instructor' | 'student';
    };
    content: string;
    timestamp: string;
    date: string;
    isAnnouncement?: boolean;
    isDeleted?: boolean;
    file?: {
        name: string;
        size: string;
        type: 'image' | 'pdf' | 'other';
        url: string;
    };
    replies?: ChatMessage[];
}

const InstructorChannelsPage = () => {
    const currentUserStr = localStorage.getItem('user');
    const currentUser = currentUserStr ? JSON.parse(currentUserStr) : null;

    const [channels, setChannels] = useState<Channel[]>([]);
    const [dms, setDms] = useState<Channel[]>([]);
    const [activeChannel, setActiveChannel] = useState<Channel | null>(null);
    const [messages, setMessages] = useState<ChatMessage[]>([]);
    const [searchQuery, setSearchQuery] = useState('');
    const [isLoadingMessages, setIsLoadingMessages] = useState(false);
    const [isSending, setIsSending] = useState(false);

    const navigate = useNavigate();
    const { logout } = useAuth();

    // Announcement Modal State
    const [isAnnouncementModalOpen, setIsAnnouncementModalOpen] = useState(false);
    const [announcementTitle, setAnnouncementTitle] = useState('');
    const [announcementContent, setAnnouncementContent] = useState('');

    // DM Search State
    const [isUserSearchOpen, setIsUserSearchOpen] = useState(false);
    const [userSearchQuery, setUserSearchQuery] = useState('');
    const [searchResults, setSearchResults] = useState<Channel[]>([]);
    
    // UI Layout State
    const [isRightSidebarOpen, setIsRightSidebarOpen] = useState(true);
    
    // Create Channel State
    const [isCreateChannelModalOpen, setIsCreateChannelModalOpen] = useState(false);
    const [isCreatingChannel, setIsCreatingChannel] = useState(false);
    const [newChannelName, setNewChannelName] = useState('');
    const [newChannelDesc, setNewChannelDesc] = useState('');
    const [targetCourseId, setTargetCourseId] = useState<string>('general');
    const [instructorCourses, setInstructorCourses] = useState<any[]>([]);

    const messagesEndRef = useRef<HTMLDivElement>(null);
    const formatTime = (ts: string) => {
        try {
            const date = new Date(ts);
            return date.toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' });
        } catch (e) { return '...'; }
    };

    const formatDateDivider = (ts: string) => {
        try {
            const date = new Date(ts);
            const today = new Date();
            const yesterday = new Date();
            yesterday.setDate(today.getDate() - 1);

            if (date.toDateString() === today.toDateString()) return 'Today';
            if (date.toDateString() === yesterday.toDateString()) return 'Yesterday';
            
            return date.toLocaleDateString([], { month: 'short', day: 'numeric', year: 'numeric' });
        } catch (e) { return 'Earlier'; }
    };

    const cleanContent = (content: string, attachmentUrl?: string) => {
        if (!content) return '';
        if (attachmentUrl && content.includes(attachmentUrl)) return '';
        if (content.includes('amazonaws.com') || content.includes('channel_attachments/')) {
            if (attachmentUrl) return '';
        }
        return content;
    };

    const mapMsg = (msg: any): ChatMessage => {
        let file = undefined;
        const getFileName = (m: any) => {
            if (m.attachmentName) return m.attachmentName;
            if (!m.attachmentUrl) return 'File';
            const cleanUrl = m.attachmentUrl.split('?')[0];
            const baseName = cleanUrl.split('/').pop() || 'File';
            if (baseName.match(/^[0-9a-f-]{36}/i)) {
                const ext = baseName.split('.').pop()?.toUpperCase();
                return ext ? `${ext} File` : 'Shared File';
            }
            return baseName;
        };

        if (msg.attachmentUrl) {
            file = {
                name: getFileName(msg),
                size: 'Linked',
                type: (msg.attachmentUrl.split('?')[0].match(/\.(jpeg|jpg|gif|png)$/i) ? 'image' : (msg.attachmentUrl.toLowerCase().split('?')[0].endsWith('.pdf') ? 'pdf' : 'other')) as 'image' | 'pdf' | 'other',
                url: msg.attachmentUrl
            };
        }

        return {
            id: String(msg.id),
            parentId: msg.parentId || msg.parent_id ? String(msg.parentId || msg.parent_id) : null,
            senderId: String(msg.senderId || msg.user_id || msg.userId),
            user: { 
                id: msg.userId || msg.user_id || msg.senderId,
                name: msg.senderName, 
                avatar: msg.senderName ? msg.senderName.charAt(0).toUpperCase() : 'U', 
                role: msg.senderRole 
            },
            content: cleanContent(msg.content, msg.attachmentUrl),
            timestamp: msg.createdAt || new Date().toISOString(),
            date: 'Feed',
            isAnnouncement: msg.type === 'announcement',
            isDeleted: !!msg.isDeleted,
            file,
            replies: msg.replies ? msg.replies.map((reply: any) => mapMsg(reply)) : []
        };
    };

    const fetchChannels = async () => {
        try {
            const token = localStorage.getItem('token');
            const API_URL = import.meta.env.VITE_API_BASE_URL || 'http://localhost:8000/api';
            
            // 1. Fetch Backend Channels
            const channelsResponse = await fetch(`${API_URL}/course-channels`, {
                headers: { 
                    'Authorization': `Bearer ${token}`,
                    'Accept': 'application/json'
                }
            });

            if (channelsResponse.status === 401) {
                logout();
                navigate('/instructor-login');
                return;
            }

            if (channelsResponse.ok) {
                const dbChannels = await channelsResponse.json();
                const lastReadMap = JSON.parse(localStorage.getItem('channels_last_read') || '{}');

                // Map DB channels to UI
                const formattedChannels: Channel[] = dbChannels.map((c: any) => {
                    const channelIdStr = c.id.toString();
                    const lastReadId = lastReadMap[channelIdStr];
                    const isUnread = c.latest_message_id && lastReadId !== c.latest_message_id;

                    return {
                        id: channelIdStr,
                        title: c.name,
                        type: 'channel',
                        description: c.description || '',
                        unread: isUnread ? 1 : 0
                    };
                });

                setChannels(formattedChannels);

                if (!activeChannel && formattedChannels.length > 0) {
                    const general = formattedChannels.find(c => c.title === 'general-discussion') || formattedChannels[0];
                    setActiveChannel(general);
                }
            }

            // 2. Fetch Instructor's Cohorts (to know which courses they can add channels to)
            const cohortsResponse = await fetch(`${API_URL}/cohorts`, {
                headers: { 
                    'Authorization': `Bearer ${token}`,
                    'Accept': 'application/json'
                }
            });
            if (cohortsResponse.ok) {
                const cohorts = await cohortsResponse.json();
                setInstructorCourses(cohorts.map((c: any) => c.course).filter(Boolean));
            }

            const dmsResponse = await fetch(`${API_URL}/direct-messages/contacts`, {
                headers: { 
                    'Authorization': `Bearer ${token}`,
                    'Accept': 'application/json'
                }
            });
            if (dmsResponse.ok) {
                setDms(await dmsResponse.json());
            }
        } catch (error) {
            console.error("Failed to fetch channels", error);
            if (error instanceof Error && (error.message.includes('fetch') || error.message.includes('Network'))) {
                toast.error("Connection lost. Redirecting to login...");
                logout();
                setTimeout(() => navigate('/instructor-login'), 2000);
            }
        }
    };

    const handleCreateChannel = async () => {
        if (!newChannelName.trim()) {
            toast.error('Channel name is required');
            return;
        }
        
        setIsCreatingChannel(true);
        try {
            const token = localStorage.getItem('token');
            const API_URL = import.meta.env.VITE_API_BASE_URL || 'http://localhost:8000/api';
            
            const response = await fetch(`${API_URL}/course-channels`, {
                method: 'POST',
                headers: { 
                    'Authorization': `Bearer ${token}`,
                    'Accept': 'application/json',
                    'Content-Type': 'application/json'
                },
                body: JSON.stringify({
                    name: newChannelName,
                    description: newChannelDesc,
                    course_id: targetCourseId === 'general' ? null : targetCourseId
                })
            });

            if (response.status === 401) {
                logout();
                navigate('/instructor-login');
                return;
            }

            if (response.ok) {
                toast.success('Channel created successfully');
                setIsCreateChannelModalOpen(false);
                setNewChannelName('');
                setNewChannelDesc('');
                fetchChannels();
            } else {
                const errorData = await response.json();
                toast.error(errorData.message || 'Failed to create channel');
            }
        } catch (error) {
            console.error("Failed to create channel", error);
            toast.error('A network error occurred');
        } finally {
            setIsCreatingChannel(false);
        }
    };

    const handleDeleteChannel = async () => {
        if (!activeChannel || activeChannel.type !== 'channel') return;
        
        if (!window.confirm(`Are you sure you want to delete the channel #${activeChannel.title}? This action cannot be undone.`)) {
            return;
        }

        try {
            const token = localStorage.getItem('token');
            const API_URL = import.meta.env.VITE_API_BASE_URL || 'http://localhost:8000/api';
            
            const response = await fetch(`${API_URL}/course-channels/${activeChannel.id}`, {
                method: 'DELETE',
                headers: { 'Authorization': `Bearer ${token}` }
            });

            if (response.ok) {
                toast.success('Channel deleted successfully');
                setActiveChannel(null);
                fetchChannels();
            } else {
                const errorData = await response.json();
                toast.error(errorData.message || 'Failed to delete channel');
            }
        } catch (error) {
            console.error("Failed to delete channel", error);
            toast.error('A network error occurred');
        }
    };

    useEffect(() => {
        fetchChannels();
    }, []);

    useEffect(() => {
        const fetchAll = async () => {
            fetchChannels();
            if (!activeChannel) return;

            setIsLoadingMessages(true);
            try {
                const token = localStorage.getItem('token');
                const API_URL = import.meta.env.VITE_API_BASE_URL || 'http://localhost:8000/api';
                
                let url = '';
                if (activeChannel.type === 'dm') {
                    url = `${API_URL}/direct-messages/${activeChannel.id}`;
                } else {
                    // It's a real Channel ID from DB
                    url = `${API_URL}/channels/${activeChannel.id}/messages`;
                }

                const response = await fetch(url, {
                    headers: { 
                        'Authorization': `Bearer ${token}`,
                        'Accept': 'application/json'
                    }
                });

                if (response.status === 401) {
                    toast.error("Session expired. Redirecting...");
                    logout();
                    setTimeout(() => navigate('/instructor-login'), 2000);
                    return;
                }

                if (response.ok) {
                    const data = await response.json();
                    const rawMsgs = Array.isArray(data) ? data : (data.messages || []);
                    
                    const formattedMsgs = rawMsgs.map((msg: any) => mapMsg(msg));
                    
                    setMessages(formattedMsgs);

                    if (formattedMsgs.length > 0) {
                        const latestMsg = formattedMsgs[formattedMsgs.length - 1];
                        const lastReadMap = JSON.parse(localStorage.getItem('channels_last_read') || '{}');
                        let needsUpdate = false;
                        if (activeChannel.type === 'channel' && lastReadMap[activeChannel.id] !== latestMsg.id) {
                            lastReadMap[activeChannel.id] = latestMsg.id;
                            needsUpdate = true;
                        } else if (activeChannel.type === 'dm' && lastReadMap[`dm_${activeChannel.id}`] !== latestMsg.id) {
                            lastReadMap[`dm_${activeChannel.id}`] = latestMsg.id;
                            needsUpdate = true;
                        }
                        
                        if (needsUpdate) {
                            localStorage.setItem('channels_last_read', JSON.stringify(lastReadMap));
                            
                            // Immediately clear the unread badge visually for the active channel
                            if (activeChannel.type === 'channel') {
                                setChannels(prev => prev.map(c => c.id === activeChannel.id ? { ...c, unread: 0 } : c));
                            } else {
                                setDms(prev => prev.map(d => d.id === activeChannel.id ? { ...d, unread: 0 } : d));
                            }
                        }
                    }
                }
            } catch (error) {
                console.error("Failed to fetch messages", error);
            } finally {
                setIsLoadingMessages(false);
            }
        };

        fetchAll();
        
        // Listen to WebSocket for real-time messages on active channel
        let currentEchoChannel: any;
        if (activeChannel && activeChannel.type === 'channel') {
            currentEchoChannel = echo.channel(`course-channel.${activeChannel.id}`)
                .listen('.message.created', (data: any) => {
                    const msg = data.message;
                    const finalMessage = mapMsg(msg);
                    
                    if (finalMessage.parentId) {
                        setMessages(prev => {
                            return prev.map(m => {
                                if (String(m.id) === String(finalMessage.parentId)) {
                                    const currentReplies = m.replies || [];
                                    const index = currentReplies.findIndex(r => String(r.id) === String(finalMessage.id));
                                    if (index === -1) {
                                        return {
                                            ...m,
                                            replies: [...currentReplies, finalMessage]
                                        };
                                    }
                                    const newReplies = [...currentReplies];
                                    newReplies[index] = { ...currentReplies[index], ...finalMessage };
                                    return {
                                        ...m,
                                        replies: newReplies
                                    };
                                }
                                return m;
                            });
                        });
                    } else {
                        setMessages(prev => {
                            const index = prev.findIndex(m => String(m.id) === String(finalMessage.id));
                            if (index === -1) {
                                return [...prev, finalMessage];
                            }
                            const newMessages = [...prev];
                            newMessages[index] = { ...prev[index], ...finalMessage };
                            return newMessages;
                        });
                    }
                    
                    // Instantly mark as read in local storage so background poll doesn't mark it unread
                    const lastReadMap = JSON.parse(localStorage.getItem('channels_last_read') || '{}');
                    lastReadMap[activeChannel.id] = msg.id;
                    localStorage.setItem('channels_last_read', JSON.stringify(lastReadMap));
                })
                .listen('.message.deleted', (data: any) => {
                    const deletedId = String(data.messageId);
                    setMessages(prev => prev.map(m => {
                        if (m.id === deletedId) {
                            return { ...m, isDeleted: true };
                        }
                        if (m.replies) {
                            return {
                                ...m,
                                replies: m.replies.map(r => r.id === deletedId ? { ...r, isDeleted: true } : r)
                            };
                        }
                        return m;
                    }));
                });
        }
        
        
        let dmEchoChannel: any;
        if (currentUser && currentUser.id) {
            dmEchoChannel = echo.private(`user.${currentUser.id}`)
                .listen('.dm.created', (data: any) => {
                    const msg = data; 
                    
                    if (activeChannel && activeChannel.type === 'dm' && String(activeChannel.id) === String(msg.senderId)) {
                        setMessages((prev: any) => {
                            const dmId = String(msg.id);
                            const index = prev.findIndex((m: any) => String(m.id) === dmId);
                            const finalMsg = {
                                id: dmId,
                                user: { 
                                    id: msg.senderId,
                                    name: msg.senderName, 
                                    role: msg.senderRole, 
                                    avatar: msg.senderName.charAt(0).toUpperCase() 
                                },
                                content: cleanContent(msg.content, msg.attachmentUrl),
                                timestamp: msg.createdAt,
                                date: 'Feed',
                                isDeleted: !!msg.isDeleted,
                                file: msg.attachmentUrl ? {
                                    name: msg.attachmentName || (msg.attachmentUrl.split('?')[0].split('/').pop()?.match(/^[0-9a-f-]{36}/i) ? 'Shared File' : msg.attachmentUrl.split('?')[0].split('/').pop() || 'Attachment'),
                                    size: 'Linked',
                                    type: (msg.attachmentUrl.split('?')[0].match(/\.(jpeg|jpg|gif|png)$/i) ? 'image' : (msg.attachmentUrl.toLowerCase().split('?')[0].endsWith('.pdf') ? 'pdf' : 'other')),
                                    url: msg.attachmentUrl
                                } : undefined
                            };

                            if (index === -1) {
                                return [...prev, finalMsg];
                            } else {
                                const newMessages = [...prev];
                                newMessages[index] = { ...prev[index], ...finalMsg };
                                return newMessages;
                            }
                        });
                        
                        // Mark instantly read in local storage
                        const lastReadMap = JSON.parse(localStorage.getItem('channels_last_read') || '{}');
                        lastReadMap[`dm_${activeChannel.id}`] = msg.id;
                        localStorage.setItem('channels_last_read', JSON.stringify(lastReadMap));
                    } else {
                        // Increment unread badge dynamically
                        setDms(prev => {
                            return prev.map(d => {
                                if (String(d.id) === String(msg.senderId)) {
                                    return { ...d, unread: (d.unread || 0) + 1 };
                                }
                                return d;
                            });
                        });
                    }
                })
                .listen('.dm.deleted', (data: any) => {
                    setMessages(prev => prev.map(m => m.id === String(data.messageId) ? { ...m, isDeleted: true } : m));
                });
        }

        return () => {
            if (currentEchoChannel && activeChannel) {
                echo.leave(`course-channel.${activeChannel.id}`);
            }
            if (dmEchoChannel) {
                echo.leave(`user.${currentUser?.id}`);
            }
        };
    }, [activeChannel]);

    // Global listener for background channels (Unread Counters)
    useEffect(() => {
        if (!channels.length) return;
        
        channels.forEach(c => {
            echo.channel(`course-channel.${c.id}`)
                .listen('.message.created', () => {
                    if (!activeChannel || activeChannel.type !== 'channel' || String(activeChannel.id) !== String(c.id)) {
                        setChannels(prev => prev.map(ch => String(ch.id) === String(c.id) ? { ...ch, unread: (ch.unread || 0) + 1 } : ch));
                    }
                });
        });

        return () => {
            channels.forEach(c => {
                if (!activeChannel || activeChannel.type !== 'channel' || String(activeChannel.id) !== String(c.id)) {
                    echo.leave(`course-channel.${c.id}`);
                }
            });
        };
    }, [channels.map(c => c.id).join(','), activeChannel?.id]);

    const handleChannelSelect = (channel: Channel) => {
        setActiveChannel(channel);
        if (channel.unread && channel.unread > 0) {
            if (channel.type === 'channel') {
                setChannels(prev => prev.map(c => c.id === channel.id ? { ...c, unread: 0 } : c));
            } else {
                setDms(prev => prev.map(d => d.id === channel.id ? { ...d, unread: 0 } : d));
            }
        }
    };

    useEffect(() => {
        messagesEndRef.current?.scrollIntoView({ behavior: 'smooth' });
    }, [messages]);

    const handleDeleteMessage = async (messageId: string) => {
        if (!confirm('Are you sure you want to delete this message?')) return;
        
        try {
            const token = localStorage.getItem('token');
            const API_URL = import.meta.env.VITE_API_BASE_URL || 'http://localhost:8000/api';
            
            let url = '';
            if (activeChannel?.type === 'dm') {
                url = `${API_URL}/direct-messages/${activeChannel.id}/${messageId}`;
            } else {
                url = `${API_URL}/channel-messages/${messageId}`;
            }

            const response = await fetch(url, {
                method: 'DELETE',
                headers: { 
                    'Authorization': `Bearer ${token}`,
                    'Accept': 'application/json'
                }
            });

            if (response.status === 401) {
                logout();
                navigate('/instructor-login');
                return;
            }

            if (response.ok) {
                setMessages(prev => prev.map(m => {
                    if (m.id === messageId) {
                        return { ...m, isDeleted: true };
                    }
                    if (m.replies) {
                        return {
                            ...m,
                            replies: m.replies.map(r => r.id === messageId ? { ...r, isDeleted: true } : r)
                        };
                    }
                    return m;
                }));
                toast.success('Message deleted');
            } else {
                toast.error('Failed to delete message');
            }
        } catch (error) {
            console.error('Delete error', error);
            toast.error('Error deleting message');
        }
    };

    const handleEditMessage = async (messageId: string, newContent: string) => {
        try {
            const token = localStorage.getItem('token');
            const API_URL = import.meta.env.VITE_API_BASE_URL || 'http://localhost:8000/api';
            
            const url = `${API_URL}/channel-messages/${messageId}`;
            
            const response = await fetch(url, {
                method: 'PUT',
                headers: { 
                    'Authorization': `Bearer ${token}`,
                    'Content-Type': 'application/json',
                    'Accept': 'application/json'
                },
                body: JSON.stringify({ content: newContent })
            });

            if (response.status === 401) {
                logout();
                navigate('/instructor-login');
                return;
            }

            if (response.ok) {
                const updatedMsg = await response.json();
                setMessages(prev => prev.map(m => {
                    if (String(m.id) === String(messageId)) {
                        return { ...m, content: updatedMsg.content };
                    }
                    if (m.replies) {
                        return {
                            ...m,
                            replies: m.replies.map(r => String(r.id) === String(messageId) ? { ...r, content: updatedMsg.content } : r)
                        };
                    }
                    return m;
                }));
                toast.success('Message updated');
            } else {
                toast.error('Failed to update message');
            }
        } catch (error) {
            console.error('Edit error', error);
            toast.error('Error updating message');
        }
    };

    const handleSendReply = async (parentId: string, content: string) => {
        if (!content.trim() || !activeChannel) return;
        
        try {
            const token = localStorage.getItem('token');
            const API_URL = import.meta.env.VITE_API_BASE_URL || 'http://localhost:8000/api';
            
            let url = '';
            if (activeChannel.type === 'dm') {
                return;
            } else {
                url = `${API_URL}/channels/${activeChannel.id}/messages`;
            }

            const formData = new FormData();
            formData.append('content', content);
            formData.append('parent_id', parentId);
            formData.append('type', 'message');

            const response = await fetch(url, {
                method: 'POST',
                headers: { 
                    'Authorization': `Bearer ${token}`,
                    'Accept': 'application/json'
                },
                body: formData
            });

            if (response.status === 401) {
                logout();
                navigate('/instructor-login');
                return;
            }

            if (response.ok) {
                const msg = await response.json();
                const finalReply = mapMsg(msg);
                
                setMessages(prev => {
                    return prev.map(m => {
                        if (String(m.id) === String(parentId)) {
                            const currentReplies = m.replies || [];
                            const alreadyExists = currentReplies.some(r => String(r.id) === String(finalReply.id));
                            if (alreadyExists) return m;
                            return {
                                ...m,
                                replies: [...currentReplies, finalReply]
                            };
                        }
                        return m;
                    });
                });
            } else {
                const errorData = await response.json();
                toast.error(errorData.message || 'Failed to post reply.');
            }
        } catch (error) {
            console.error('Send reply error', error);
            toast.error('Error posting reply');
        }
    };

    const handleSendMessage = async (content: string, attachment: File | null = null, msgType: 'message' | 'announcement' = 'message') => {
        const finalContent = content || '';
        if (!finalContent.trim() && !attachment) return;
        if (!activeChannel) return;
        if (isSending) return;

        setIsSending(true);

        const originalMessage = finalContent;
        const fileToUpload = attachment;
        const optimisticId = 'temp-' + Date.now();

        const tempMsg: ChatMessage = {
             id: optimisticId,
             user: { 
                 id: currentUser?.id || 'temp',
                 name: 'You', 
                 avatar: 'Y', 
                 role: 'instructor' 
             },
             content: fileToUpload ? (originalMessage || 'Sending file...') : originalMessage,
             timestamp: new Date().toISOString(),
             date: 'Feed',
             isAnnouncement: msgType === 'announcement',
             isDeleted: false
        };
        setMessages(prev => [...prev, tempMsg]);

        try {
            const token = localStorage.getItem('token');
            const API_URL = import.meta.env.VITE_API_BASE_URL || 'http://localhost:8000/api';

            let url = '';
            if (activeChannel.type === 'dm') {
                url = `${API_URL}/direct-messages/${activeChannel.id}`;
            } else {
                url = `${API_URL}/channels/${activeChannel.id}/messages`;
            }

            const formData = new FormData();
            formData.append('content', originalMessage || 'Shared a file');
            formData.append('type', msgType);
            if (fileToUpload) {
                formData.append('attachment', fileToUpload);
            }

            const response = await fetch(url, {
                method: 'POST',
                headers: { 
                    'Authorization': `Bearer ${token}`,
                    'Accept': 'application/json'
                },
                body: formData
            });

            if (response.status === 401) {
                logout();
                navigate('/instructor-login');
                return;
            }

            if (response.ok) {
                const msg = await response.json();
                
                let fileDeta = undefined;
                if (msg.attachmentUrl) {
                    fileDeta = {
                        name: msg.attachmentName || (msg.attachmentUrl.split('/').pop()?.match(/^[0-9a-f-]{36}/i) ? 'Shared File' : msg.attachmentUrl.split('/').pop() || 'Attachment'),
                        size: 'Linked',
                        type: (msg.attachmentUrl.match(/\.(jpeg|jpg|gif|png)$/i) ? 'image' : (msg.attachmentUrl.toLowerCase().endsWith('.pdf') ? 'pdf' : 'other')) as 'image' | 'pdf' | 'other',
                        url: msg.attachmentUrl
                    };
                }

                const finalMessage: ChatMessage = {
                    id: String(msg.id),
                    user: { 
                        id: msg.userId || msg.user_id || msg.senderId,
                        name: msg.senderName, 
                        avatar: msg.senderName.charAt(0).toUpperCase(), 
                        role: msg.senderRole 
                    },
                    content: msg.content,
                    timestamp: msg.createdAt,
                    date: 'Feed',
                    isAnnouncement: msg.type === 'announcement',
                    file: fileDeta,
                    isDeleted: !!msg.isDeleted,
                };
                
                setMessages(prev => {
                    const alreadyExists = prev.some(m => String(m.id) === String(finalMessage.id));
                    if (alreadyExists) {
                        return prev.filter(m => m.id !== optimisticId);
                    }
                    return prev.map(m => m.id === optimisticId ? finalMessage : m);
                });
            } else {
                const errorData = await response.json();
                toast.error(errorData.message || 'Failed to post message.');
            }
        } catch (error) {
            console.error('Error posting message.', error);
            toast.error('Network error while sending message.');
        } finally {
            setIsSending(false);
        }
    };





    const StatusDot = ({ status }: { status?: string }) => {
        const color = status === 'online' ? 'var(--lgl-success)' : status === 'away' ? 'var(--lgl-warning)' : 'var(--index-text-secondary)';
        return <Circle size={10} fill={color} color={color} style={{ flexShrink: 0 }} />;
    };



    return (
        <div className="comm-module animate-fade-in-up">
            <style>{`
                .staff-scope .comm-module {
                    display: flex;
                    flex-direction: column;
                    height: calc(100vh - 120px);
                    background: white;
                    border-radius: 20px;
                    border: 1px solid var(--index-border-color);
                    overflow: hidden;
                    font-family: 'Inter', system-ui, sans-serif;
                    box-shadow: 0 10px 30px -10px rgba(0,0,0,0.05);
                }

                .staff-scope .comm-header {
                    display: flex;
                    align-items: center;
                    padding: 1rem 1.5rem;
                    border-bottom: 1px solid var(--index-border-color);
                    background: var(--index-hover-bg);
                    gap: 1rem;
                }

                .staff-scope .search-bar-global {
                    flex: 1;
                    max-width: 600px;
                    display: flex;
                    align-items: center;
                    background: white;
                    border: 1.5px solid var(--index-border-color);
                    border-radius: 12px;
                    padding: 0 1rem;
                    transition: all 0.2s;
                }
                .search-bar-global:focus-within {
                    border-color: var(--index-primary-color);
                    box-shadow: 0 0 0 3px var(--index-accent-soft-bg);
                }
                .search-bar-global input {
                    border: none;
                    outline: none;
                    padding: 0.75rem;
                    width: 100%;
                    font-size: 0.9rem;
                    background: transparent;
                }

                .staff-scope .comm-body {
                    display: flex;
                    flex: 1;
                    overflow: hidden;
                    min-height: 0;
                }

                /* Sub Sidebar Profile (Left Panel) */
                .staff-scope .sub-sidebar {
                    width: 260px;
                    background: var(--index-text-heading);
                    display: flex;
                    flex-direction: column;
                    border-right: 1px solid var(--index-text-heading);
                    flex-shrink: 0;
                    overflow-y: auto;
                }
                .sub-sidebar::-webkit-scrollbar { width: 4px; }
                .sub-sidebar::-webkit-scrollbar-thumb { background: rgba(255,255,255,0.1); border-radius: 10px; }

                .staff-scope .sidebar-section {
                    padding: 1.5rem 1rem 0.5rem;
                }
                .sidebar-section h3 {
                    font-size: 0.75rem;
                    text-transform: uppercase;
                    letter-spacing: 0.05em;
                    font-weight: 700;
                    margin: 0 0 0.5rem 0.75rem;
                    color: var(--index-text-faint);
                    display: flex;
                    justify-content: space-between;
                    align-items: center;
                }

                .staff-scope .nav-item {
                    display: flex;
                    align-items: center;
                    gap: 12px;
                    padding: 0.5rem 0.75rem;
                    border-radius: 6px;
                    cursor: pointer;
                    color: var(--index-text-faint);
                    margin-bottom: 2px;
                    text-decoration: none;
                    font-size: 0.95rem;
                    font-weight: 500;
                    position: relative;
                }
                .nav-item:hover {
                    background: rgba(255,255,255,0.08);
                    color: var(--index-hover-bg);
                }
                .nav-item.active {
                    background: var(--index-primary-hover);
                    color: white;
                    font-weight: 600;
                }
                .nav-item .truncate {
                    white-space: nowrap;
                    overflow: hidden;
                    text-overflow: ellipsis;
                    flex: 1;
                }

                .staff-scope .status-dot-wrapper {
                    position: absolute;
                    bottom: -2px;
                    right: -2px;
                    border: 2px solid var(--index-text-heading);
                    border-radius: 50%;
                    background: var(--index-text-heading);
                }
                .nav-item:hover .status-dot-wrapper {
                    border-color: var(--index-text-heading);
                }
                .nav-item.active .status-dot-wrapper {
                    border-color: var(--index-primary-hover);
                    background: var(--index-primary-hover);
                }

                .staff-scope .unread-pill {
                    background: white;
                    color: var(--index-text-heading);
                    font-size: 0.7rem;
                    font-weight: 900;
                    padding: 2px 8px;
                    border-radius: 20px;
                    min-width: 20px;
                    text-align: center;
                }
                .nav-item.active .unread-pill {
                    background: white;
                    color: var(--index-primary-hover);
                }

                .staff-scope .badge {
                    background: var(--lgl-error);
                    color: white;
                    font-size: 0.72rem;
                    font-weight: 800;
                    padding: 2px 8px;
                    border-radius: 20px;
                    margin-left: auto;
                    box-shadow: 0 2px 4px color-mix(in srgb, var(--lgl-error) 20%, transparent);
                    animation: pulse 2s infinite;
                }

                @keyframes pulse {
                    0% { transform: scale(1); }
                    50% { transform: scale(1.1); }
                    100% { transform: scale(1); }
                }

                /* Main Chat Area */
                .staff-scope .chat-area {
                    flex: 1;
                    display: flex;
                    flex-direction: column;
                    background: white;
                    min-width: 0;
                    min-height: 0;
                    position: relative;
                }

                /* Right Sidebar */
                .staff-scope .right-sidebar {
                    width: 300px;
                    background: var(--index-hover-bg);
                    border-left: 1px solid var(--index-border-color);
                    display: flex;
                    flex-direction: column;
                    flex-shrink: 0;
                    overflow-y: auto;
                }
                .right-sidebar h3 {
                    margin: 0;
                    font-weight: 800;
                    color: var(--index-text-heading);
                    font-size: 1rem;
                }
                .staff-scope .right-sidebar-section {
                    padding: 1.5rem;
                    border-bottom: 1px solid var(--index-border-color);
                }

                .staff-scope .chat-header {
                    padding: 1rem 1.5rem;
                    border-bottom: 1px solid var(--index-border-color);
                    display: flex;
                    justify-content: space-between;
                    align-items: center;
                    background: white;
                }
                .staff-scope .chat-header-title {
                    font-weight: 800;
                    font-size: 1.1rem;
                    color: var(--index-text-heading);
                    display: flex;
                    align-items: center;
                    gap: 8px;
                }

                .staff-scope .chat-messages {
                    flex: 1;
                    overflow-y: auto;
                    padding: 1.5rem;
                    display: flex;
                    flex-direction: column;
                    min-height: 0;
                }

                .staff-scope .date-divider {
                    display: flex;
                    align-items: center;
                    text-align: center;
                    margin: 2rem 0;
                }
                .date-divider::before, .date-divider::after {
                    content: '';
                    flex: 1;
                    border-bottom: 1px solid var(--index-border-color);
                }
                .date-divider span {
                    padding: 0 1rem;
                    font-size: 0.75rem;
                    font-weight: 700;
                    color: var(--index-text-secondary);
                    text-transform: uppercase;
                }

                .staff-scope .message-item {
                    display: flex;
                    gap: 1rem;
                    margin-bottom: 1.5rem;
                }
                .message-item:hover {
                    background: var(--index-hover-bg);
                    border-radius: 8px;
                }
                .staff-scope .message-avatar {
                    width: 40px;
                    height: 40px;
                    border-radius: 10px;
                    background: var(--index-primary-color);
                    color: white;
                    display: flex;
                    align-items: center;
                    justify-content: center;
                    font-weight: 800;
                    font-size: 1.1rem;
                    flex-shrink: 0;
                }
                .staff-scope .message-content {
                    flex: 1;
                }
                .staff-scope .message-header {
                    display: flex;
                    align-items: baseline;
                    gap: 8px;
                    margin-bottom: 4px;
                }
                .staff-scope .message-user {
                    font-weight: 800;
                    color: var(--index-text-heading);
                    font-size: 0.95rem;
                }
                .staff-scope .message-time {
                    font-size: 0.75rem;
                    color: var(--index-text-faint);
                    font-weight: 600;
                }
                .staff-scope .message-text {
                    color: var(--index-text-secondary);
                    font-size: 0.95rem;
                    line-height: 1.5;
                    white-space: pre-wrap;
                }

                .staff-scope .instructor-message {
                    background: var(--index-hover-bg);
                    padding: 0.75rem;
                    border-radius: 12px;
                    border-left: 3px solid var(--index-text-heading);
                    margin-left: -0.75rem;
                    margin-right: -0.75rem;
                }

                .staff-scope .announcement-message {
                    border: 1px solid var(--index-danger-bg-soft);
                    background: var(--index-card-bg);
                    border-left: 4px solid var(--lgl-error);
                }

                .announcement-message .message-user {
                    color: var(--lgl-error);
                }


                /* File Attachment display */
                .staff-scope .file-attachment {
                    display: flex;
                    align-items: center;
                    gap: 1rem;
                    padding: 1rem;
                    border: 1px solid var(--index-border-color);
                    border-radius: 12px;
                    margin-top: 0.5rem;
                    background: var(--index-hover-bg);
                    max-width: 400px;
                    transition: all 0.2s;
                }
                .file-attachment:hover {
                    border-color: var(--index-text-faint);
                    background: white;
                }
                .staff-scope .file-icon-box {
                    width: 40px;
                    height: 40px;
                    border-radius: 8px;
                    background: var(--index-accent-soft-bg);
                    color: var(--index-primary-color);
                    display: flex;
                    align-items: center;
                    justify-content: center;
                }

                /* Input Area */
                .staff-scope .chat-input-container {
                    padding: 0 1.5rem 1.5rem;
                    background: white;
                }
                .staff-scope .chat-input-wrapper {
                    border: 1.5px solid var(--index-border-color);
                    border-radius: 16px;
                    background: var(--index-card-bg);
                    padding: 0.5rem;
                    transition: all 0.2s;
                }
                .chat-input-wrapper:focus-within {
                    border-color: var(--index-primary-color);
                    box-shadow: 0 4px 6px -1px var(--index-accent-soft-bg);
                    background: white;
                }
                .staff-scope .file-preview-strip {
                    padding: 0.5rem;
                    display: flex;
                    align-items: center;
                    gap: 1rem;
                    border-bottom: 1px solid var(--index-border-color);
                }

                /* Responsiveness Overrides */
                @media (max-width: 1024px) {
                    .staff-scope .right-sidebar {
                        position: fixed;
                        top: 0;
                        right: 0;
                        height: 100%;
                        z-index: 2000;
                        box-shadow: -10px 0 30px rgba(0,0,0,0.1);
                        width: 280px;
                        display: ${isRightSidebarOpen ? 'flex' : 'none'};
                    }
                    .staff-scope .comm-module {
                        height: calc(100vh - 120px);
                        border-radius: 0;
                        border: none;
                    }
                }

                @media (max-width: 768px) {
                    .staff-scope .comm-header {
                        padding: 0.75rem 1rem;
                    }
                    .staff-scope .search-bar-global {
                        display: none;
                    }
                    .staff-scope .sub-sidebar {
                        width: 100%;
                        display: ${activeChannel ? 'none' : 'flex'};
                    }
                    .staff-scope .chat-area {
                        width: 100%;
                        display: ${activeChannel ? 'flex' : 'none'};
                    }
                    .staff-scope .comm-module {
                        height: calc(100vh - 120px);
                    }
                    .staff-scope .nav-item {
                        padding: 1rem;
                        font-size: 1.1rem;
                    }
                    .staff-scope .chat-header {
                        padding: 0.75rem 1rem;
                    }
                    .staff-scope .chat-messages {
                        padding: 1rem;
                    }
                    .staff-scope .chat-input-container {
                        padding: 0 0.75rem 0.75rem;
                    }
                }

                @keyframes fadeIn {
                    from { opacity: 0; }
                    to { opacity: 1; }
                }
                
                @keyframes slideUp {
                    from { opacity: 0; transform: translateY(20px); }
                    to { opacity: 1; transform: translateY(0); }
                }
            `}</style>

            {/* Global Top Search Bar */}
            <div className="comm-header">
                {activeChannel && (
                    <button 
                        className="md:hidden" 
                        onClick={() => setActiveChannel(null)}
                        style={{ background: 'none', border: 'none', display: 'flex', alignItems: 'center' }}
                    >
                        <Search size={20} className="md:hidden" style={{ marginRight: '8px' }} />
                        Back
                    </button>
                )}
                <div className="search-bar-global">
                    <Search size={18} color="var(--index-text-faint)" />
                    <input 
                        type="text" 
                        placeholder="Search messages, files, and channels..." 
                        value={searchQuery}
                        onChange={(e) => setSearchQuery(e.target.value)}
                    />
                    <Filter size={18} color="var(--index-text-faint)" style={{ cursor: 'pointer' }} />
                </div>
            </div>

            <div className="comm-body">
                {/* Left Panel (Internal Sidebar) */}
                <div className="sub-sidebar">
                    <div className="sidebar-section">
                        <h3>Channels <Plus size={16} style={{ cursor: 'pointer', color: 'var(--index-text-secondary)', background: 'var(--index-border-color)', borderRadius: '4px', padding: '2px' }} onClick={() => setIsCreateChannelModalOpen(true)} /></h3>
                        {channels.map(channel => (
                            <div 
                                key={channel.id} 
                                className={`nav-item ${activeChannel?.id === channel.id && activeChannel?.type === 'channel' ? 'active' : ''}`}
                                onClick={() => handleChannelSelect(channel)}
                            >
                                <Hash size={18} />
                                <span className="truncate">{channel.title}</span>
                                {channel.unread && channel.unread > 0 && !(activeChannel?.id === channel.id && activeChannel?.type === 'channel') && <span className="badge">{channel.unread}</span>}
                            </div>
                        ))}
                    </div>

                    {/* Direct Messages Section */}
                    <div className="sidebar-section">
                        <h3 style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center' }}>
                            Direct Messages 
                            <Plus 
                                size={16} 
                                style={{ cursor: 'pointer', color: 'var(--index-text-secondary)', background: 'var(--index-border-color)', borderRadius: '4px', padding: '2px' }} 
                                onClick={() => setIsUserSearchOpen(true)}
                            />
                        </h3>
                        {dms.length === 0 && (
                            <div style={{ padding: '0 0.75rem', fontSize: '0.8rem', color: 'var(--index-text-faint)', fontStyle: 'italic' }}>
                                No active chats. Click + to start.
                            </div>
                        )}
                        {dms.map(dm => (
                            <div 
                                key={dm.id} 
                                className={`nav-item ${activeChannel?.id === dm.id && activeChannel?.type === 'dm' ? 'active' : ''}`}
                                onClick={() => handleChannelSelect(dm)}
                            >
                                <div style={{ position: 'relative' }}>
                                    <div style={{ width: '20px', height: '20px', borderRadius: '6px', background: 'var(--index-primary-color)', color: 'white', display: 'flex', alignItems: 'center', justifyContent: 'center', fontSize: '0.6rem', fontWeight: 800 }}>
                                        {dm.avatar || dm.title.charAt(0)}
                                    </div>
                                    <div className="status-dot-wrapper">
                                        <StatusDot status={dm.status} />
                                    </div>
                                </div>
                                <span className="truncate">{dm.title}</span>
                                {dm.unread && dm.unread > 0 && !(activeChannel?.id === dm.id && activeChannel?.type === 'dm') && <span className="badge">{dm.unread}</span>}
                            </div>
                        ))}
                    </div>
                </div>

                {/* Right Panel (Main Chat Interface) */}
                {activeChannel ? (
                    <>
                    <div className="chat-area">
                        {/* Chat Header */}
                        <div className="chat-header">
                            <div className="chat-header-title">
                                {activeChannel.type === 'channel' ? <Hash size={20} color="var(--index-text-secondary)" /> : <StatusDot status={activeChannel.status} />}
                                {activeChannel.title}
                            </div>
                            <div style={{ display: 'flex', gap: '16px', color: 'var(--index-text-secondary)', alignItems: 'center' }}>
                                <div 
                                    onClick={() => setIsRightSidebarOpen(!isRightSidebarOpen)}
                                    style={{ cursor: 'pointer', display: 'flex', alignItems: 'center', gap: '6px', background: isRightSidebarOpen ? 'var(--index-hover-bg)' : 'transparent', padding: '6px 12px', borderRadius: '8px', transition: 'all 0.2s' }}
                                >
                                    {activeChannel.type === 'channel' ? <Users size={18} /> : <Info size={18} />}
                                    <span style={{ fontSize: '0.85rem', fontWeight: 600 }}>Details</span>
                                </div>
                                {activeChannel.type === 'channel' && activeChannel.title !== 'general-discussion' && (
                                    <button 
                                        onClick={handleDeleteChannel}
                                        style={{ background: 'var(--index-danger-bg-soft)', border: '1px solid var(--index-danger-bg-soft)', color: 'var(--lgl-error)', cursor: 'pointer', display: 'flex', alignItems: 'center', justifyItems: 'center', padding: '6px', borderRadius: '8px', transition: 'all 0.2s', marginLeft: '4px' }}
                                        title="Delete Channel"
                                    >
                                        <Trash2 size={16} />
                                    </button>
                                )}
                            </div>
                        </div>

                        {/* Chat Messages */}
                        {/* Chat Messages */}
                        <div className="chat-messages" style={{ display: 'flex', flexDirection: 'column' }}>
                            {messages.length === 0 ? (
                                <div style={{ 
                                    flex: 1, 
                                    display: 'flex', 
                                    flexDirection: 'column', 
                                    alignItems: 'center', 
                                    justifyContent: 'center', 
                                    padding: '4rem 2rem',
                                    textAlign: 'center',
                                    backgroundColor: 'var(--index-hover-bg)'
                                }}>
                                    <div style={{ 
                                        width: '80px', 
                                        height: '80px', 
                                        background: 'var(--index-card-bg)', 
                                        borderRadius: '24px', 
                                        display: 'flex', 
                                        alignItems: 'center', 
                                        justifyContent: 'center', 
                                        marginBottom: '1.5rem',
                                        boxShadow: '0 10px 15px -3px rgba(0, 0, 0, 0.1)',
                                        border: '1px solid var(--index-border-color)'
                                    }}>
                                        <Megaphone size={40} color="var(--index-primary-color)" />
                                    </div>
                                    <h2 style={{ margin: '0 0 0.5rem', fontWeight: 900, fontSize: '1.8rem', color: 'var(--index-text-heading)' }}>
                                        Start the conversation
                                    </h2>
                                    <p style={{ margin: '0 0 2.5rem', fontSize: '1.05rem', color: 'var(--index-text-secondary)', maxWidth: '450px', lineHeight: 1.6 }}>
                                        This channel is empty. As the instructor, you can kick things off by sharing a welcome message, uploading course materials, or posting an announcement.
                                    </p>
                                </div>
                            ) : isLoadingMessages ? (
                                <div style={{ display: 'flex', flexDirection: 'column', alignItems: 'center', justifyContent: 'center', height: '100%', padding: '4rem 2rem' }}>
                                    <Loader2 size={48} className="animate-spin" style={{ color: 'var(--index-text-heading)', margin: '0 auto 1.5rem' }} />
                                    <p style={{ margin: '0', fontSize: '1rem', color: 'var(--index-text-secondary)', fontWeight: 600 }}>Loading messages...</p>
                                </div>
                            ) : (
                                <>
                                    {messages.map((msg, index) => {
                                        const showDate = index === 0 || formatDateDivider(msg.timestamp) !== formatDateDivider(messages[index - 1].timestamp);
                                        
                                        const isMine = currentUser && String(msg.user.id) === String(currentUser.id);
                                        const compact = !showDate && index > 0 && String(messages[index - 1].user.id) === String(msg.user.id) &&
                                                        (new Date(msg.timestamp).getTime() - new Date(messages[index - 1].timestamp).getTime() < 5 * 60 * 1000);

                                         const premiumMsg: Message = {
                                             id: msg.id,
                                             senderName: msg.user.name,
                                             senderRole: msg.user.role || 'student',
                                             type: msg.isAnnouncement ? 'announcement' : 'message',
                                             content: msg.content,
                                             attachmentUrl: msg.file?.url,
                                             isDeleted: msg.isDeleted,
                                             createdAt: formatTime(msg.timestamp),
                                             parentId: msg.parentId,
                                             senderId: msg.senderId,
                                             replies: msg.replies ? msg.replies.map((reply: ChatMessage) => ({
                                                 id: reply.id,
                                                 senderName: reply.user.name,
                                                 senderRole: reply.user.role || 'student',
                                                 type: reply.isAnnouncement ? 'announcement' : 'message',
                                                 content: reply.content,
                                                 attachmentUrl: reply.file?.url,
                                                 isDeleted: reply.isDeleted,
                                                 createdAt: formatTime(reply.timestamp),
                                                 parentId: reply.parentId,
                                                 senderId: reply.senderId
                                             })) : []
                                         };

                                         return (
                                             <React.Fragment key={msg.id}>
                                                 {showDate && (
                                                     <div className="date-divider">
                                                         <span>{formatDateDivider(msg.timestamp)}</span>
                                                     </div>
                                                 )}
                                                 <MessageCard 
                                                     message={premiumMsg} 
                                                     viewerRole="instructor" 
                                                     onDelete={() => handleDeleteMessage(msg.id)}
                                                     onEdit={isMine ? (newContent) => handleEditMessage(msg.id, newContent) : undefined}
                                                     isMine={isMine}
                                                     compact={compact}
                                                     currentUserId={currentUser ? String(currentUser.id) : undefined}
                                                     onSendReply={(content) => handleSendReply(msg.id, content)}
                                                     onDeleteReply={handleDeleteMessage}
                                                     onEditReply={handleEditMessage}
                                                 />
                                             </React.Fragment>
                                         );
                                    })}
                                </>
                            )}
                            <div ref={messagesEndRef} />
                        </div>

                        {/* Input Area */}
                        <div className="chat-input-container">
                            <ChatInput 
                                onSendMessage={handleSendMessage} 
                                isSending={isSending}
                                placeholder={activeChannel ? (activeChannel.type === 'channel' ? `Message #${activeChannel.title}` : `Message ${activeChannel.title}`) : 'Select a channel to send a message'}
                            />
                        </div>
                    </div>
                    {isRightSidebarOpen && (
                        <div className="right-sidebar">
                            <div className="right-sidebar-section" style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between' }}>
                                <h3>Details</h3>
                                <X size={20} style={{ cursor: 'pointer', color: 'var(--index-text-secondary)' }} onClick={() => setIsRightSidebarOpen(false)} />
                            </div>
                            <div className="right-sidebar-section">
                                <h4 style={{ margin: '0 0 12px', fontSize: '0.8rem', color: 'var(--index-text-faint)', textTransform: 'uppercase', fontWeight: 800 }}>About</h4>
                                <div style={{ display: 'flex', alignItems: 'center', gap: '12px', marginBottom: '16px' }}>
                                    <div style={{ width: '48px', height: '48px', borderRadius: '12px', background: 'var(--index-border-color)', display: 'flex', alignItems: 'center', justifyContent: 'center' }}>
                                        {activeChannel?.type === 'channel' ? <Hash size={24} color="var(--index-text-secondary)" /> : <Users size={24} color="var(--index-text-secondary)" />}
                                    </div>
                                    <div>
                                        <div style={{ fontWeight: 800, color: 'var(--index-text-heading)' }}>{activeChannel.title}</div>
                                        {activeChannel.type === 'channel' && <div style={{ fontSize: '0.8rem', color: 'var(--index-text-secondary)' }}>{activeChannel.participants || 'Instructor'} participants</div>}
                                    </div>
                                </div>
                                <p style={{ margin: 0, fontSize: '0.9rem', color: 'var(--index-text-secondary)', lineHeight: 1.5 }}>
                                    {activeChannel.description || 'No description available for this channel.'}
                                </p>
                            </div>
                            {activeChannel.type === 'channel' && (
                                <div className="right-sidebar-section">
                                    <h4 style={{ margin: '0 0 12px', fontSize: '0.8rem', color: 'var(--index-text-faint)', textTransform: 'uppercase', fontWeight: 800 }}>Files & Links</h4>
                                    <div style={{ fontSize: '0.9rem', color: 'var(--index-text-secondary)', fontStyle: 'italic' }}>Shared files will appear here...</div>
                                </div>
                            )}
                        </div>
                    )}
                </>
                ) : (
                    <div style={{ flex: 1, display: 'flex', alignItems: 'center', justifyContent: 'center', background: 'var(--index-hover-bg)', flexDirection: 'column', color: 'var(--index-text-faint)', padding: '2rem', textAlign: 'center' }}>
                        <div style={{ width: '80px', height: '80px', background: 'var(--index-card-bg)', borderRadius: '24px', display: 'flex', alignItems: 'center', justifyContent: 'center', marginBottom: '1.5rem', boxShadow: '0 4px 6px -1px rgba(0,0,0,0.05)' }}>
                            <Hash size={40} color="var(--index-text-faint)" />
                        </div>
                        <h3 style={{ margin: '0 0 0.5rem', fontWeight: 900, color: 'var(--index-text-heading)', fontSize: '1.5rem' }}>No Channel Selected</h3>
                        <p style={{ marginTop: '0.5rem', fontSize: '1rem', color: 'var(--index-text-secondary)', maxWidth: '350px', lineHeight: 1.6 }}>
                            {channels.length === 0 
                                ? "You haven't been assigned to any courses yet. Once assigned, your class channels will appear in the sidebar." 
                                : "Select a discussion channel or a direct message from the sidebar to begin communicating."}
                        </p>
                        {channels.length > 0 && (
                            <button 
                                onClick={() => setActiveChannel(channels[0])}
                                style={{ marginTop: '1.5rem', background: 'var(--index-primary-color)', color: 'white', border: 'none', padding: '10px 20px', borderRadius: '10px', fontWeight: 700, cursor: 'pointer' }}
                            >
                                Open General Channel
                            </button>
                        )}
                    </div>
                )}
            </div>            {/* Announcement Modal */}
            {isAnnouncementModalOpen && (
                <div style={{ position: 'fixed', top: 0, left: 0, right: 0, bottom: 0, background: 'rgba(0,0,0,0.5)', zIndex: 1000, display: 'flex', alignItems: 'center', justifyContent: 'center', padding: '1rem' }}>
                    <div style={{ background: 'var(--index-card-bg)', width: '100%', maxWidth: '500px', borderRadius: '16px', overflow: 'hidden', boxShadow: '0 20px 25px -5px rgba(0,0,0,0.1)' }}>
                        <div style={{ padding: '1.25rem', borderBottom: '1px solid var(--index-border-color)', display: 'flex', alignItems: 'center', justifyContent: 'space-between' }}>
                            <h3 style={{ margin: 0, fontWeight: 800 }}>Post Announcement</h3>
                            <X size={20} style={{ cursor: 'pointer' }} onClick={() => setIsAnnouncementModalOpen(false)} />
                        </div>
                        <div style={{ padding: '1.25rem' }}>
                            <div style={{ marginBottom: '1.25rem' }}>
                                <label style={{ display: 'block', fontSize: '0.85rem', fontWeight: 700, color: 'var(--index-text-secondary)', marginBottom: '0.5rem' }}>Title</label>
                                <input 
                                    type="text" 
                                    value={announcementTitle}
                                    onChange={(e) => setAnnouncementTitle(e.target.value)}
                                    style={{ width: '100%', padding: '0.75rem', borderRadius: '10px', border: '1px solid var(--index-border-color)' }}
                                />
                            </div>
                            <div style={{ marginBottom: '1.25rem' }}>
                                <label style={{ display: 'block', fontSize: '0.85rem', fontWeight: 700, color: 'var(--index-text-secondary)', marginBottom: '0.5rem' }}>Content</label>
                                <textarea 
                                    value={announcementContent}
                                    onChange={(e) => setAnnouncementContent(e.target.value)}
                                    style={{ width: '100%', padding: '0.75rem', borderRadius: '10px', border: '1px solid var(--index-border-color)', minHeight: '120px' }}
                                />
                            </div>
                            <div style={{ display: 'flex', gap: '12px' }}>
                                <button onClick={() => setIsAnnouncementModalOpen(false)} style={{ flex: 1, border: 'none', background: 'var(--index-hover-bg)', padding: '0.75rem', borderRadius: '10px' }}>Cancel</button>
                                <button 
                                    onClick={() => handleSendMessage(announcementTitle + ": " + announcementContent, null, 'announcement')}
                                    style={{ flex: 2, border: 'none', background: 'var(--index-primary-color)', color: 'white', padding: '0.75rem', borderRadius: '10px' }}
                                >
                                    Post
                                </button>
                            </div>
                        </div>
                    </div>
                </div>
            )}

            {/* User Search Modal for DMs */}
            {isUserSearchOpen && (
                <div style={{ position: 'fixed', top: 0, left: 0, right: 0, bottom: 0, background: 'rgba(0,0,0,0.5)', zIndex: 1000, display: 'flex', alignItems: 'center', justifyContent: 'center', padding: '1rem' }}>
                    <div style={{ background: 'var(--index-card-bg)', width: '100%', maxWidth: '400px', borderRadius: '16px', overflow: 'hidden', boxShadow: '0 20px 25px -5px rgba(0,0,0,0.1)' }}>
                        <div style={{ padding: '1.25rem', borderBottom: '1px solid var(--index-border-color)', display: 'flex', alignItems: 'center', justifyContent: 'space-between' }}>
                            <h3 style={{ margin: 0, fontWeight: 800 }}>New Message</h3>
                            <X size={20} style={{ cursor: 'pointer' }} onClick={() => setIsUserSearchOpen(false)} />
                        </div>
                        <div style={{ padding: '1.25rem' }}>
                            <div style={{ position: 'relative', marginBottom: '1.5rem' }}>
                                <Search size={18} style={{ position: 'absolute', left: '12px', top: '50%', transform: 'translateY(-50%)', color: 'var(--index-text-faint)' }} />
                                <input 
                                    type="text" 
                                    placeholder="Search by name..."
                                    value={userSearchQuery}
                                    onChange={async (e) => {
                                        setUserSearchQuery(e.target.value);
                                        if (e.target.value.length >= 2) {
                                            const token = localStorage.getItem('token');
                                            const API_URL = import.meta.env.VITE_API_BASE_URL || 'http://localhost:8000/api';
                                            const res = await fetch(`${API_URL}/direct-messages/search?q=${e.target.value}`, {
                                                headers: { 'Authorization': `Bearer ${token}` }
                                            });
                                            if (res.ok) setSearchResults(await res.json());
                                        } else {
                                            setSearchResults([]);
                                        }
                                    }}
                                    style={{ width: '100%', padding: '0.75rem 0.75rem 0.75rem 2.5rem', borderRadius: '10px', border: '1px solid var(--index-border-color)' }}
                                />
                            </div>
                            
                            <div style={{ maxHeight: '300px', overflowY: 'auto' }}>
                                {searchResults.map(user => (
                                    <div 
                                        key={user.id}
                                        onClick={() => {
                                            setActiveChannel(user);
                                            setDms(prev => prev.find(d => d.id === user.id) ? prev : [user, ...prev]);
                                            setIsUserSearchOpen(false);
                                            setUserSearchQuery('');
                                            setSearchResults([]);
                                        }}
                                        style={{ padding: '0.75rem', borderRadius: '8px', cursor: 'pointer', display: 'flex', alignItems: 'center', gap: '10px' }}
                                    >
                                        <div style={{ width: '32px', height: '32px', borderRadius: '8px', background: 'var(--index-primary-color)', color: 'white', display: 'flex', alignItems: 'center', justifyContent: 'center', fontWeight: 700 }}>
                                            {user.title.charAt(0)}
                                        </div>
                                        <div>
                                            <p style={{ margin: 0, fontWeight: 700 }}>{user.title}</p>
                                            <p style={{ margin: 0, fontSize: '0.75rem', color: 'var(--index-text-secondary)' }}>{user.type}</p>
                                        </div>
                                    </div>
                                ))}
                            </div>
                        </div>
                    </div>
                </div>
            )}

            {/* Create Channel Modal */}
            {isCreateChannelModalOpen && (
                <div style={{ position: 'fixed', top: 0, left: 0, right: 0, bottom: 0, background: 'color-mix(in srgb, var(--lgl-charcoal) 60%, transparent)', backdropFilter: 'blur(4px)', zIndex: 1000, display: 'flex', alignItems: 'center', justifyContent: 'center', padding: '1rem', animation: 'fadeIn 0.2s ease-out' }}>
                    <div style={{ background: 'var(--index-card-bg)', width: '100%', maxWidth: '480px', borderRadius: '24px', padding: '2.5rem', boxShadow: '0 25px 50px -12px rgba(0,0,0,0.25)', animation: 'slideUp 0.3s ease-out' }}>
                        <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: '2rem' }}>
                            <div>
                                <h2 style={{ margin: 0, fontWeight: 900, fontSize: '1.5rem', color: 'var(--index-text-heading)' }}>Create Channel</h2>
                                <p style={{ margin: '0.25rem 0 0', color: 'var(--index-text-secondary)', fontSize: '0.9rem' }}>Set up a new space for discussion.</p>
                            </div>
                            <button 
                                onClick={() => setIsCreateChannelModalOpen(false)}
                                style={{ background: 'var(--index-hover-bg)', border: 'none', borderRadius: '50%', width: '36px', height: '36px', display: 'flex', alignItems: 'center', justifyContent: 'center', cursor: 'pointer', transition: 'background 0.2s' }}
                            >
                                <X size={20} color="var(--index-text-secondary)" />
                            </button>
                        </div>
                        
                        <div style={{ marginBottom: '1.75rem' }}>
                            <label style={{ display: 'block', marginBottom: '0.5rem', fontSize: '0.85rem', fontWeight: 800, color: 'var(--index-text-heading)', textTransform: 'uppercase', letterSpacing: '0.05em' }}>Channel Name <span style={{ color: 'var(--lgl-error)' }}>*</span></label>
                            <div style={{ position: 'relative' }}>
                                <div style={{ position: 'absolute', left: '1rem', top: '50%', transform: 'translateY(-50%)', color: 'var(--index-text-faint)' }}>
                                    <Hash size={18} />
                                </div>
                                <input 
                                    type="text" 
                                    placeholder="e.g. assignment-help"
                                    value={newChannelName}
                                    onChange={(e) => setNewChannelName(e.target.value.toLowerCase().replace(/\\s+/g, '-'))}
                                    style={{ width: '100%', padding: '0.875rem 1rem 0.875rem 2.5rem', borderRadius: '12px', border: '2px solid var(--index-border-color)', fontSize: '0.95rem', background: 'var(--index-hover-bg)', fontWeight: 600, color: 'var(--index-text-heading)', transition: 'all 0.2s', outline: 'none' }}
                                    onFocus={(e) => { e.currentTarget.style.borderColor = 'var(--index-primary-color)'; e.currentTarget.style.background = 'var(--index-card-bg)'; }}
                                    onBlur={(e) => { e.currentTarget.style.borderColor = 'var(--index-border-color)'; e.currentTarget.style.background = 'var(--index-hover-bg)'; }}
                                />
                            </div>
                        </div>

                        <div style={{ marginBottom: '1.75rem' }}>
                            <label style={{ display: 'block', marginBottom: '0.5rem', fontSize: '0.85rem', fontWeight: 800, color: 'var(--index-text-heading)', textTransform: 'uppercase', letterSpacing: '0.05em' }}>Description (Optional)</label>
                            <textarea 
                                placeholder="What is this channel about?"
                                value={newChannelDesc}
                                onChange={(e) => setNewChannelDesc(e.target.value)}
                                style={{ width: '100%', padding: '1rem', borderRadius: '12px', border: '2px solid var(--index-border-color)', fontSize: '0.95rem', background: 'var(--index-hover-bg)', minHeight: '100px', resize: 'none', transition: 'all 0.2s', outline: 'none' }}
                                onFocus={(e) => { e.currentTarget.style.borderColor = 'var(--index-primary-color)'; e.currentTarget.style.background = 'var(--index-card-bg)'; }}
                                onBlur={(e) => { e.currentTarget.style.borderColor = 'var(--index-border-color)'; e.currentTarget.style.background = 'var(--index-hover-bg)'; }}
                            />
                        </div>

                        <div style={{ marginBottom: '2.5rem' }}>
                            <label style={{ display: 'block', marginBottom: '0.5rem', fontSize: '0.85rem', fontWeight: 800, color: 'var(--index-text-heading)', textTransform: 'uppercase', letterSpacing: '0.05em' }}>Course Association</label>
                            <select 
                                value={targetCourseId}
                                onChange={(e) => setTargetCourseId(e.target.value)}
                                style={{ width: '100%', padding: '0.875rem 1rem', borderRadius: '12px', border: '2px solid var(--index-border-color)', fontSize: '0.95rem', background: 'var(--index-hover-bg)', fontWeight: 600, color: 'var(--index-text-heading)', cursor: 'pointer', outline: 'none', appearance: 'none' }}
                                onFocus={(e) => { e.currentTarget.style.borderColor = 'var(--index-primary-color)'; e.currentTarget.style.background = 'var(--index-card-bg)'; }}
                                onBlur={(e) => { e.currentTarget.style.borderColor = 'var(--index-border-color)'; e.currentTarget.style.background = 'var(--index-hover-bg)'; }}
                            >
                                <option value="general">Global (Visible to Everyone)</option>
                                {instructorCourses.map(course => (
                                    <option key={course.id} value={course.id}>{course.title}</option>
                                ))}
                            </select>
                        </div>

                        <div style={{ display: 'flex', gap: '12px' }}>
                            <button 
                                onClick={() => setIsCreateChannelModalOpen(false)} 
                                disabled={isCreatingChannel}
                                style={{ flex: 1, border: 'none', background: 'var(--index-hover-bg)', color: 'var(--index-text-secondary)', padding: '1rem', borderRadius: '12px', fontWeight: 800, cursor: isCreatingChannel ? 'not-allowed' : 'pointer', transition: 'background 0.2s' }}
                            >
                                Cancel
                            </button>
                            <button 
                                onClick={handleCreateChannel}
                                disabled={isCreatingChannel || !newChannelName.trim()}
                                style={{ flex: 2, border: 'none', background: (!newChannelName.trim() || isCreatingChannel) ? 'var(--index-text-faint)' : 'var(--index-primary-color)', color: 'white', padding: '1rem', borderRadius: '12px', fontWeight: 800, cursor: (!newChannelName.trim() || isCreatingChannel) ? 'not-allowed' : 'pointer', display: 'flex', alignItems: 'center', justifyContent: 'center', gap: '8px', transition: 'all 0.2s', boxShadow: (!newChannelName.trim() || isCreatingChannel) ? 'none' : '0 10px 15px -3px var(--index-accent-soft-bg)' }}
                            >
                                {isCreatingChannel ? (
                                    <>
                                        <Loader2 size={18} className="animate-spin" /> Creating...
                                    </>
                                ) : (
                                    'Create Channel'
                                )}
                            </button>
                        </div>
                    </div>
                </div>
            )}
        </div>
    );
};

export default InstructorChannelsPage;
